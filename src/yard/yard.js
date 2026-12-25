// The rocket yard: the player builds the rocket right at the launch pad. A toy train brings the parts (train.js), a crane stacks them (crane.js, work.js)
// on the pad (stack.js), signs on the hull show what the rocket will do (signs.js), a wind machine tests it (wind.js). The logic is
// sim/workshop.js, the same as in the paper workshop before it. Frame: metres from the middle of the pad, x east (the sea), y up, z south (to the camera).
import { t as tongue } from '../story/lang.js';
import * as THREE from 'three';
import { Stage } from '../garage/stage.js';
import { Rig } from '../garage/rig.js';
import { Cotton } from '../view/cotton.js';
import { EAST } from '../view/pad.js';
import { LAUNCH } from '../sim/launchSite.js';
import { R } from '../sim/planet.js';
import { meshHeightDir } from '../sim/tiles.js';
import { BUILDS, PARTS } from '../sim/parts.js';
import { trayOf, inspect, culprit, tidy, MAX_H } from '../sim/workshop.js';
import { YardPage } from './page.js';
import { Train } from './train.js';
import { Crane } from './crane.js';
import { Stack, DECK } from './stack.js';
import { Work } from './work.js';
import { Signs } from './signs.js';
import { Beam } from './beam.js';
import { Wind } from './wind.js';
import { Inside } from './inside.js';
import { Launch } from './launch.js';
import { Moments } from './moments.js';
import { bendPoint } from '../view/bend.js';
import { fitView } from './views.js';
import { beat, heights } from './pieces.js';
import * as T from './words.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), W = V(), A = V(), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const low = s => s.replace(/on the tray/g, 'on the train').replace(/the mat\b/g, 'the pad').replace('Drag a part', 'Tap a part').replace(/fairing ring/g, 'shell ring').replace('Close the fairing', 'Close the shells').replace(/under the fairing/g, 'under the shells').replace('vacuum engine', 'wide engine');

export class Yard extends Stage {
  constructor(parts) {
    super(parts); this.speaker = 'beto'; this.rig = new Rig(this.camera, this.M); this.rig.low = -1e9; this.rig.limit = [34, 7, 30]; this.ray.layers.enable(29); this.focus = V(); this.box = 26; this.time = 0; this.way = 'Back'; this.t = 0; this.mode = 'off'; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.last = null; this.drift = 0;
  }
  get view() { return this.game.view; }
  get near() { return clamp((this.rig.dist || 50) * 0.03, 0.15, 6); }
  get free() { return !!this.o.free || !BUILDS[this.id]; }
  get mission() { return this.free ? null : this.id; }
  // Height of the ground at a place of the yard, over the middle of the pad.
  ground(x, z) { const p = W.set(x, 0, z).applyMatrix4(this.M), l = p.length(); return meshHeightDir(p.x / l, p.y / l, p.z / l) + R - l; }

  // o: { free, tip: { stamp, why }, ids, time, onLaunch(ids), onExit() }
  async open(id, o) {
    this.game.view.group.visible = false; if (this.page) this.clear(); const token = this.token = {}; this.id = id; this.o = o; this.active = true; this.mode = 'off'; this.time = o.time; this.t = 0; const pad = this.game.pad, o0 = pad.at(0, 0, 0), y = o0.clone().normalize(), ex = EAST.clone().addScaledVector(y, -EAST.dot(y)).normalize(), ez = V().crossVectors(ex, y); this.zenith = y; this.frameOf(new THREE.Matrix4().makeBasis(ex, y, ez).setPosition(o0)); this.focus.copy(o0).addScaledVector(y, 6); this.box = 26; this.root.matrix.copy(this.M); this.scene.add(this.root); this.root.updateMatrixWorld(true);
    document.body.classList.add('yd-on'); this.rig.resize(innerWidth, innerHeight); this.rig.zoom = 1; this.rig.shake = 0; this.rig.sway = 1; this.rig.go({ at: [4, 13, 0], w: 0, h: 0, min: 74, az: -24, el: 9, fov: 36 }, 0); const kit = await this.model('yard'); await document.fonts?.load?.('600 40px Fredoka', 'Nose').catch(() => {}); if (this.token !== token) return; this.nodes = kit.nodes; this.build();
  }
  build() {
    const id = this.id, plan = this.free ? [] : BUILDS[id].stack, pad = this.game.pad, tip = this.o.tip, view = this.view; view.setHigh(false); this.train ||= new Train(this, this.nodes); this.crane ||= new Crane(this, this.nodes); this.dust ||= new Cotton(this.scene, 150, { shadow: false }); this.train.g.visible = this.crane.g.visible = true; this.train.away = false; this.train.top = 60; this.plan = plan; this.page = this.lesson = new YardPage(this, id); window.__lesson = this.page; this.page.machine = this; this.work = new Work(this); this.stack = new Stack(this, plan); this.signs = new Signs(this); this.beam ||= new Beam(this); this.wind = new Wind(this); this.insideView = new Inside(this); this.launcher = new Launch(this); this.moments = new Moments(this); this.train.load(trayOf(this.mission)); this.warned = false; this.tipNote = null; this.talkT = 0; this.stillT = 0; this.tested = false;
    const p = plan.length ? inspect(plan, id) : null; this.planX = p; this.most = p ? Math.max(p.push, p.weight) : 0; pad.setRocket(plan.length ? plan : ['x'], this.planH = plan.length ? heights(plan).h : 9); pad.swing = pad.want = 1; pad.turnArms(); if (this.o.ids?.length) this.stack.start(this.o.ids); this.crane.H = 8; this.crane.Hwant = this.jib(); this.judge(); this.handles(); this.mode = 'intro'; this.introT = 0; const first = this.stack.next, to = first ? this.train.wagonOf(first.want) : this.train.wagons[0], old = !!this.o.ids?.length; this.train.goal = null; this.train.v = 0; this.train.scroll = (to?.s || 0) - (old ? 14 : 34); this.train.roll(to?.i ?? 0, old ? 3.6 : 2.5); this.train.dirty = true;
    this.assets?.play?.('lab', this.sound.ctx); this.page.play('servo', 0.2, 0.8); this.opened = performance.now(); this.greet(tip, old); this.frame(0); this.rig.go(this.shot(), old ? 1.7 : 2.6);
  }
  // The crane's jib has to be over the rocket, with room for the part on the hook.
  jib() { return clamp(DECK + Math.max(this.planH, this.stack?.tall || 0) + 5.6, 15, 33); }

  // ---------- The picture ----------
  // How high the picture has to reach: over the place of the next part while the rocket grows, and over all of it in the end. So the train stays near and big.
  get seen() { const S = this.stack, n = S.next, all = Math.max(this.planH, S.h, 8); if (!n || this.helping || this.mode === 'launch') return all; return Math.min(all, Math.max(10.5, S.tall + 3.6, n.ty + PARTS[n.want].h + 3.6)); }
  shot() {
    if (this.mode === 'inside') return this.insideView.shot(); if (this.mode === 'test') return this.wind.shot(); const close = this.moments?.view; if (close) return fitView(close.pts, { d: close.d, c: close.c, free: this.rig.free, aspect: this.rig.aspect }); const h = this.seen + (this.moments?.raise || 0), port = innerWidth < innerHeight, flat = innerHeight < 520 && !port, most = Math.max(...this.train.wagons.map(w => w.tall), 4), d = flat ? 54 : 62, c = clamp((most * d - 4 * (d - 21)) / 21, 9, 15), x = this.signs.x;
    return fitView([[0, DECK + h + 1.1, 0], [x + 2.1, DECK, 1], [-x - 1, DECK, 1], [0, this.train.y(0) - 0.25, 22.6], [port ? 3.4 : 4.6, 1, 22.4], [port ? -3.4 : -4.6, 1, 22.4]], { d, c, free: this.rig.free, aspect: this.rig.aspect });
  }
  refit(sec = 0) { const v = this.shot(); if (sec) this.rig.go(v, sec); else this.rig.view = v; }
  aim(e) {   // what is drawn lies a little lower than it is (view/bend.js): the pointer's ray is lifted by as much
    super.aim(e); const r = this.ray.ray, p = r.at(this.mode === 'inside' ? 10 : 48, A), q = bendPoint(p.clone(), this.camera); p.addScaledVector(p.clone().sub(q), 1); r.direction.copy(p).sub(r.origin).normalize(); return this.ray;
  }
  // The parts on the train are found by their picture: on the bend of the track, boxes would hide one another.
  hit(e, list, test) {
    const h = super.hit(e, list, test), T = this.train; if (this.mode !== 'build' || list !== this.page?.dragables) return h; T.meant = T.over = null; if (!this.canRoll()) return h;
    const n = T.under(e, e.pointerType === 'touch' ? 24 : 12); if (!n || n.out && h && this.stack.cells.some(c => c.box === h.obj)) return h; T.meant = n.q; if (e.type === 'pointermove') T.over = n.q; return { obj: n.q.wagon.box, point: n.q.g.position.clone().applyMatrix4(this.M) };
  }
  down(e) { this.last = e; this.stillT = 0; if (this.mode === 'launch' || this.mode === 'off') return; this.handles(); super.down(e); if (this.ptr?.h) this.train.over = null; } move(e) { this.last = e; if (this.train && e.target !== this.canvas) this.train.over = null; super.move(e); } up(e) { this.last = e; this.stillT = 0; super.up(e); }
  handles() { const L = this.page; if (!L) return; const on = this.mode === 'build'; L.dragables = on ? [...this.train.wagons.map(w => w.box), ...this.stack.cells.map(c => c.box), this.train.band] : this.mode === 'inside' ? this.insideView.handles : this.mode === 'test' ? this.wind.handles : []; L.tapables = on ? this.signs.taps : []; }
  canRoll() { return this.mode === 'build' && !this.work.held; }
  canTouch(c) { return this.mode === 'build' && !this.work.held && (!!c.has || !!c.want); }

  // ---------- Building ----------
  pick(item) { if (this.mode !== 'build' || item.state !== 'train' || this.moments.tapped(item)) return; this.touched(); this.moments.stop(); this.page.play('click', 0.5, 1.15); const w = item.wagon; if (this.work.pick(item) && this.train.mid !== w.i) this.train.roll(w.i); }
  empty(w) { this.touched(); this.moments.stop(); this.train.roll(w.i); this.page.play('tick', 0.3); this.page.say(w.n > 1 ? `All of these are on the rocket already.` : `The ${T.NAME[w.id].toLowerCase()} ${/s$/.test(T.NAME[w.id]) ? 'are' : 'is'} on the rocket already. Tap it there to take it off.`); }
  roll(k) { if (!this.canRoll()) return; this.touched(); this.calm = true; this.train.step(k); this.page.play('click', 0.3, 1.1); }
  refuse(why, item) { this.page.play('miss', 0.4); this.page.say(why === 'tall' ? `Stop, the crane is only ${MAX_H} m tall! Take something off first.` : `There already ${item.id === 'fins' ? 'are fins' : 'are boosters'} down there. Drag them where you want them.`); }
  tapCell(c) { if (this.moments.tapped(c)) return; this.touched(); this.moments.stop(); if (c.has) { if (c.has.state === 'stack') { this.took = c.has.id; this.work.off(c.has); } } else if (c.want) { this.train.roll(c.want); this.page.play('tick', 0.4, 1.2); this.page.say(this.nextWords(c.want)); } }
  touched() { this.stillT = 0; this.hinted = false; this.signs.told = null; this.page.root.classList.add('yd-used'); }
  // Something on the rocket is different now. item: what has just landed; quiet: no words
  changed(item, quiet = false) { this.moments.stop(); this.judge(); this.handles(); if (this.mode !== 'build' && this.mode !== 'intro') return; this.crane.Hwant = this.jib(); this.refit(); if (!quiet) this.talk(item); }
  landed(item) {
    if (this.mode === 'off') return; this.calm = false; this.changed(item, true); if (!this.moments.landed(item)) this.talk(item); const n = this.stack.next; if (n && !this.work.queue.length && (this.id === 'm4' || this.helping || !this.train.next(this.train.wagons[this.train.mid]?.id))) this.train.roll(n.want, this.helping ? 14 : 6.5); if (!n && this.stack.exact && !this.praised && !this.work.queue.length && this.X.ready) { this.praised = true; this.page.play('checkpoint', 0.5); if (item.id !== 'booster') this.page.shout('It all fits!', 'good small', 1.3); }
  }
  judge() {
    const S = this.stack, ids = S.ids(), X = this.X = inspect(ids, this.mission), whole = tidy(S.cells.filter(c => c.has || c.want), c => S.idOf(c)); this.done = this.free ? X : inspect(whole.map(c => S.idOf(c)), this.mission); this.whole = whole; this.sorted = tidy(S.cells.filter(c => c.has), c => c.has.id); if (X.ready) this.warned = false; if (this.tipNote && !X.notes.some(n => n.id === this.tipNote.id)) this.tipNote = null; const L = this.page, body = ids.some(i => !PARTS[i].side);
    this.arrows(); this.signs.show(body); L.setSpeed(X, X.need); L.show([L.test, L.go], body); L.go.label(this.warned ? 'Launch anyway' : 'Launch'); L.go.el.classList.toggle('yd-ready', X.ready && (this.free || S.full)); L.show(L.help, !this.free && !S.exact); this.warn();
  }
  arrows(X = this.X) { this.signs.set(X, this.most, Math.max(this.planH, X.h), X.has('booster') || this.plan.includes('booster')); }
  // Notes that will still be true when the plan is complete.
  sure() { return this.free ? this.X.notes.filter(n => !n.soft) : this.done.notes.filter(n => !n.soft); }
  noteNow() { const X = this.X, full = this.free || this.stack.full; return this.tipNote || (full ? X.notes.find(n => !n.soft) : this.sure()[0]) || null; }
  // The sign on the part that is wrong.
  warn() {
    const L = this.page, n = this.mode === 'build' || this.mode === 'intro' ? this.noteNow() : null; L.untag('note'); this.wrong = n; if (!n || !this.X.ids.length || this.work?.busy && !this.work.held && this.helping) return; const full = this.free || this.stack.full || this.tipNote === n, list = full ? this.sorted : this.whole, c = n.part !== undefined ? list[n.part] : null, y = c ? () => A.set(-1.1, DECK + c.y + PARTS[this.stack.idOf(c)].h / 2, 1) : n.miss && n.where === 'bottom' ? () => A.set(-1.1, DECK + 0.6, 1) : n.miss ? () => A.set(-0.6, DECK + this.stack.h + 0.2, 1) : n.pin ? () => this.signs.ball.position : n.gauge ? null : () => A.set(-1.1, DECK + 1, 1); if (y) L.note('note', n.title, y);
  }
  fixOf(n) { const text = tongue(n.text), fix = tongue(n.fix || ''), first = text.match(/^.*?[.!?…](?=\s|$)/)?.[0] || text, a = `${text} ${fix}`.trim(), b = `${first} ${fix}`.trim(); return low(a.length > 128 || (a.match(/[.!?…](\s|$)/g) || []).length > 2 ? b : a).replace(/(\d+) (kN|m\/s|km\/h)/g, '<b>$1&nbsp;$2</b>'); }
  // What the caption says after a part has landed or come off.
  talk(item) {
    const L = this.page, S = this.stack, X = this.X, n = this.noteNow(), next = S.next; if (this.helping || this.moments.talks) return; if (n) return L.say(this.fixOf(n)); if (!X.ids.length) return L.say(this.free ? T.HELLO.own : T.HELLO[this.id]);
    if (this.free) return L.say(item ? `<b>${tongue(T.NAME[item.id])}.</b> ${tongue(T.DID[item.id])}` : X.ready ? 'It will fly! Test it, or go straight to the <b>launch</b>.' : T.HELLO.own); if (next && X.ready) return L.say(`It would even fly like this! But the plan has room for the <b>${T.NAME[next.want].toLowerCase()}</b>.`); if (X.ready) return L.say(S.exact ? (this.tested ? 'Ready, and tested. Press <b>Launch</b>!' : 'Nothing is missing. Give it to the <b>wind machine</b> first, or launch it right away.') : 'Not the plan, but it will fly! <b>Test</b> it, or launch it right away.');
    if (next) { const t = this.nextWords(next.want); L.say(item ? `${this.didWords(item.id)} ${t}` : t); }
  }
  // The next words come a little later, so that the last ones can be read; not at all if something else was said by then.
  soon(sec, fn) { this.late = { t: sec, was: this.page.said, fn }; }
  get hush() { const k = T.TRY[this.id]; return !this.free && k && !this.moments.seen(k) && T.HUSH[k] || {}; }
  didWords(id) { return this.hush.did?.[id] || T.DID[id]; }
  nextWords(id) { return this.stack.items.some(q => q.id === id) && T.AGAIN[id] || this.hush.next?.[id] || T.NEXT[id]; }
  greet(tip, old) {
    const L = this.page, X = this.X; if (tip) { this.tipNote = X.ids.length ? culprit(tip.stamp, X) : null; if (this.tipNote && !this.tipNote.title) this.tipNote = null; const n = this.tipNote || this.noteNow(); this.warn(); setTimeout(() => { if (L.dead) return; L.shout(tip.stamp || 'Oops!', 'bad small', 1.8); L.play('stamp', 0.6, 0.85); }, 700); L.say(n ? this.fixOf(n) : tip.why && tip.why.length < 130 ? `<u>${tip.why}</u> Change something, then try again!` : 'That was a good <b>experiment</b>. Now you know what to do differently!'); return; } if (old) return L.say(X.ready ? 'Your rocket from last time. Launch it, or try something <b>new</b>!' : 'Your rocket from last time. It is not quite right yet.'); L.say(T.HELLO[this.free ? 'own' : this.id]);
  }
  explain(id) { if (this.mode !== 'build' || this.work.held) return; this.touched(); this.moments.stop(); const L = this.page; if (!this.X.stages.length && id !== 'weight') { L.say(T.SIGN.push(this.X)); return; } if (id === 'speed') { const s = this.X, more = s.need && s.speed < s.need ? ` The trip needs <b>${s.need}</b>, it has ${Math.floor(s.speed)}.` : s.need ? ` This trip needs <b>${s.need} m/s</b>.` : ''; L.say(s.stages.length > 1 && more ? `Each stage adds its strip of speed.${more}` : `${T.SIGN.speed(s)}`); L.speed.classList.remove('new'); void L.speed.offsetWidth; L.speed.classList.add('new'); } else { L.say(T.SIGN[id](this.X)); this.signs.flash(id); } L.play('tick', 0.45, 1.3); }
  middle(w) { this.hinted = false; }

  // ---------- Build it for me ----------
  buildAll() {
    if (this.mode !== 'build' || this.helping || this.work.held) return; this.touched(); this.moments.stop(); const S = this.stack; for (const c of [...S.cells]) if (c.has && c.has.id !== c.want) this.work.off(c.has); this.helping = true; this.page.play('click', 0.5); this.page.say('Mind your heads! The crane knows the plan <b>by heart</b>.'); this.page.show(this.page.help, false); const n = S.cells.filter(c => c.want && c.has?.id !== c.want).length || 1; this.work.fast = 0.66 / clamp(5.6 / n, 0.45, 0.74); this.helpT = 0.25;   // six seconds for a big rocket
  }
  helpMore(dt) {   // one after the other, so that every wagon can roll to the middle
    if (!this.helping || (this.helpT -= dt) > 0) return; const W0 = this.work, S = this.stack; if (W0.queue.length || W0.homes.length > 1) return; const c = S.next; if (!c) { if (!W0.busy) { this.helping = false; W0.fast = 1; this.changed(null); } return; } const q = this.train.next(c.want); if (!q) { this.helping = false; W0.fast = 1; return; } this.train.roll(c.want, 15); W0.pick(q);
  }

  // ---------- Test, look inside, launch ----------
  test() { if (this.mode !== 'build' || this.work.held || this.helping) return; this.touched(); this.moments.stop(); this.work.settle(); this.judge(); if (!this.X.ids.some(i => !PARTS[i].side)) return; this.mode = 'test'; this.page.untag('note'); this.wind.start(); this.handles(); }
  lookIn(id = this.train.wagons[this.train.mid]?.id, how) { if (this.mode !== 'build' || this.work.held || this.helping || !id) return; this.touched(); this.moments.stop(); this.work.settle(); this.mode = 'inside'; this.page.untag('note'); this.page.play('click', 0.5); this.insideView.open(id, how); this.handles(); }
  back(sec = 1.4) { this.mode = 'build'; this.page.root.classList.remove('yd-in', 'yd-test'); this.judge(); this.handles(); this.refit(sec); this.page.lay = 0; }
  launch() {
    if (this.mode !== 'build' || this.work.held || this.helping) return; this.touched(); this.moments.stop(); this.work.settle(); this.judge(); const L = this.page, X = this.X; if (X.hold) { L.oops('Not yet!', low(tongue(X.hold.hold))); this.tipNote = null; this.warn(); return; } if (!X.ready && !this.warned) { const n = this.noteNow() || X.notes.find(q => !q.soft); this.warned = true; L.go.label('Launch anyway'); L.play('miss', 0.4); L.shout('Sure?', 'bad small', 1.2); L.say(n ? this.fixOf(n) : 'Something is still missing. You can launch it <b>anyway</b>.'); return; }
    this.mode = 'launch'; L.untag(); this.progress?.build?.(this.id, X.ids); this.handles(); this.launcher.start(X.ids);
  }

  // ---------- Every frame ----------
  frame(dt) {
    if (!this.page) { this.rig.update(dt); return; } dt = Math.min(dt, 0.05); this.t += dt; const L = this.page, S = this.stack; beat(dt); if (this.mode === 'intro') { this.introT += dt; if (this.introT > 0.9 && L.root.classList.contains('soon')) L.arrived(); if (this.introT > (this.o.ids?.length ? 1.4 : 2.1)) { this.mode = 'build'; this.handles(); this.warn(); } }
    if (this.late && this.mode === 'build' && (this.late.t -= dt) < 0) { const q = this.late; this.late = null; if (L.said === q.was && !this.moments.talks) q.fn(); }
    this.helpMore(dt); if (this.mode === 'build' || this.mode === 'intro' || this.mode === 'launch') this.work.update(dt); this.wind.update(dt); this.insideView.update(dt); this.launcher.update(dt); if (this.page !== L) return; S.update(dt, this.mode === 'build' || this.mode === 'intro' ? S.next : null); this.train.update(dt, this.t); this.crane.update(dt); this.signs.update(dt); this.moments.update(dt); this.hint(dt);
    if ((this.fitT = (this.fitT || 0) - dt) < 0 && !this.rig.path && this.rig.t >= 1) { this.fitT = 0.35; if (this.mode !== 'launch') this.refit(); } this.rig.update(dt); this.launcher.pin(); this.dust.step(dt, this.camera.position); L.frame(dt); L.fx.settle?.(); L.place(dt);
  }
  // Nothing happens for a while: the light shows which part goes where, and later the train rolls there by itself.
  hint(dt) {
    const S = this.stack, n = S.next, on = this.mode === 'build' && n && !this.helping && !this.work.busy && !this.moments.talks; this.stillT += dt; let show = false; if (on) { const w = this.train.wagonOf(n.want), first = this.id === 'm4'; if (w && this.stillT > (this.calm ? 16 : first ? 3 : 8) && !this.hinted && this.train.still && this.train.mid !== w.i) { this.hinted = true; this.train.roll(w.i, 3.4); } const q = this.train.next(n.want); show = !!q && (first ? this.stillT > 0.5 : this.stillT > 9.5) && this.train.still && this.train.mid === w.i; if (show) this.beam.aim(q.g.position, q.size.top, n); } this.beam.update(dt, show);
  }
  key(e, down) {
    if (!down || this.cards.isOpen) return; const c = e.code; if (this.mode === 'inside') { if (c === 'Enter' || c === 'Backspace') { this.insideView.close(); e.preventDefault(); } else this.insideView.key?.(e); return; } if (this.mode !== 'build') return; if (c === 'ArrowLeft' || c === 'KeyA') this.roll(-1); else if (c === 'ArrowRight' || c === 'KeyD') this.roll(1); else if (c === 'Enter' && !e.repeat && document.activeElement === document.body) { const w = this.train.wagons[this.train.goal === null ? this.train.mid : this.train.near(this.train.goal)], q = w && this.train.next(w.id); if (q) this.pick(q); else if (w) this.empty(w); } else if (c === 'Backspace' && !e.repeat) { const l = this.stack.cells.filter(q => q.has && q.has.state === 'stack'), last = this.stack.order.length ? [...this.stack.order].reverse().find(q => l.includes(q)) || l.at(-1) : l.at(-1); const extra = l.filter(q => !q.want).at(-1); if (extra || last) { this.touched(); this.work.off((extra || last).has); } e.preventDefault(); } else if (c === 'KeyI') this.lookIn();
  }

  // ---------- Dust and noise ----------
  puff(p, vx, vy, vz, size, life, color = '#ffffff', grow = 2.2) { const m = this.M.elements, x = V().copy(p).applyMatrix4(this.M), d = (a, b, c, i) => a * m[i] + b * m[4 + i] + c * m[8 + i]; this.dust.spawn(x.x, x.y, x.z, d(vx, vy, vz, 0), d(vx, vy, vz, 1), d(vx, vy, vz, 2), size, life, color, { grow, drag: 2.4, up: [this.zenith.x * 0.3, this.zenith.y * 0.3, this.zenith.z * 0.3] }); }
  thud(y, k) { const L = this.page; if (!L || L.dead) return; L.play('touchdown', 0.22 + 0.3 * k, 1.5 - 0.45 * k); L.play('stamp', 0.18 + 0.25 * k, 0.8); const n = Math.round(8 + 7 * k); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.random() * 0.3, v = 3.4 + 2.6 * k; this.puff(A.set(Math.cos(a) * 1.15, y + 0.1, Math.sin(a) * 1.15), Math.cos(a) * v, 0.5 + Math.random() * 0.7, Math.sin(a) * v, 0.13 + 0.12 * k, 0.42 + Math.random() * 0.3, '#f3ecdc', 2); } this.rig.shake = Math.max(this.rig.shake, 0.25 * k); }

  resize(w, h) { this.rig.resize(w, h); this.fitT = 0; const L = this.page; if (L) { L.lay = 0; L.shown = null; if (this.X) L.setSpeed(this.X, this.X.need); } }
  exit() { if (this.mode === 'inside') return this.insideView.close(); if (this.mode === 'test' && this.wind.stop()) return; if (this.mode === 'launch') return; this.o.onExit(); }
  toggleSoundNow() { return this.toggleSound(); }
  clear() { this.token = this.late = null; this.launcher?.dispose(); this.wind?.dispose(); this.insideView?.dispose(); this.moments?.dispose(); this.page?.dispose(); this.signs?.dispose(); this.train?.clear(); for (const h of this.work?.homes || []) h.item.g.removeFromParent(); this.work?.held?.item.g.removeFromParent(); this.stack?.dispose(); this.beam?.update(0, false); this.dust?.clear(); this.dust?.step(0); this.page = this.lesson = null; this.praised = this.helping = this.calm = false; document.body.classList.remove('yd-on'); this.canvas.style.cursor = ''; this.ptr = null; this.fingers.clear(); }
  // Called by the game the moment something else begins. A rocket that goes on to fly stays until the flight's own stands in its place.
  close() { if (!this.active) return; this.active = false; const keep = this.mode === 'launch' ? this.launcher.keep() : null; this.mode = 'off'; if (keep) keep(() => { this.root.removeFromParent(); }); else this.root.removeFromParent(); this.clear(); if (!keep) this.game.pad.want = this.game.pad.swing; }
}
