// The small surprises: every mission has one new idea, and here it happens on the pad, while you build. An engine that coughs because it is thirsty (m5),
// a rocket that comes apart in the air and flies on (m6), a breeze that makes the glass tinkle (m7), a look into a huge bell (m8), two arrows
// that are almost the same (m11, m12) and a parachute on the Moon (m12). Nothing is asked that cannot be tried: a ring on the real thing, and off it goes. They are
// short and never in the way: whatever the player does next ends them.
import * as THREE from 'three';
import { PARTS } from '../sim/parts.js';
import { G0 } from '../sim/planet.js';
import { Flecks } from '../garage/air.js';
import { DECK } from './stack.js';
import { MOMENT as T, TRY } from './words.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, V = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), Q = new THREE.Quaternion();
const BREEZE = 'uniform float uK; vec4 wind(vec3 p) { return vec4(17.0 * uK, 0.8 * sin(p.x * 0.9 + p.z * 2.0), 0.5 * cos(p.x * 0.8), 0.0); }';

export class Moments {
  constructor(yard) { this.yard = yard; this.talks = false; this.act = null; this.later = null; this.raise = 0; this.view = null; this.asking = this.two = null; }
  get L() { return this.yard.page; }
  seen(k) { return !!this.yard.progress?.get?.(`yard:${k}`); }
  mark(k) { this.yard.progress?.set?.(`yard:${k}`, 1); }
  play(act, on) { this.stop(on); this.act = act; this.talks = true; act.t = 0; }
  soon(fn, sec = 0.9) { this.later = { fn, t: sec }; }
  // Whatever goes on here is over: the player does something else. on: only this part of it, the next one follows
  stop(on = false) { this.later = null; if (this.asking) { this.asking = null; this.L?.noSpots(); } if (this.two && !on) { this.two = null; this.L.untag('won-carry', 'won-drop'); this.L.shown = null; this.yard.arrows(); this.L.setSpeed(this.yard.X, this.yard.X.need); } const a = this.act; this.act = null; this.talks = false; this.raise = 0; if (this.view) { this.view = null; if (this.yard.mode === 'build') this.yard.refit(0.9); } a?.end?.(); }
  // The camera goes close to a place: half its width, from y0 to y1, at z metres south of the rocket.
  near(w, y0, y1, z = 0, d = 42) { this.view = { pts: [[-w, y0, z], [w, y0, z], [-w, y1, z], [w, y1, z]], d, c: (y0 + y1) / 2 + (z ? 5 : 2) }; this.yard.refit(0.8); }
  // Something to try: rings on the real things (spots as in L.point). then(id) comes when one was tapped; part(q): the ring that a tap on the part itself means. A player who
  // only waits is shown it all the same (show), or left in peace after a while.
  ask(q, spots, then, part, show = false) { const L = this.L, me = this.asking = { t: 0, part, show }; this.talks = true; L.point(q, spots).then(id => { if (this.asking !== me) return; this.asking = null; this.talks = false; L.unflag(); then(id); }); }
  // A part was tapped while there are rings: true if that was an answer.
  tapped(q) { const id = q && this.asking?.part(q); if (!id) return false; this.L.choose(id); return true; }

  // A part has landed. True: the words for it are ours.
  landed(item) {
    const Y = this.yard, m = Y.mission, S = Y.stack, X = Y.X, n = S.next, id = item.id; if (!m || Y.helping || Y.work.queue.length) return false; this.stop();
    if (m === 'm5' && id === 'engine_l' && !X.push) return this.cough(item, false); if (m === 'm5' && id === 'tank_s' && X.push > 0) { const e = S.items.find(q => q.id === 'engine_l'); if (e) return this.cough(e, true); }
    if (m === 'm7' && id === 'glasssat' && !X.has('fairing')) return this.breeze(item);
    const ask = S.full && X.ready && TRY[m]; if (ask && !this.seen(ask)) this.soon(() => this[ask](), 1.7);
    if (n?.want === 'booster' && S.order.every(c => c.has || c === n) && X.push < X.weight * 1.3) { Y.signs.flash('push'); Y.signs.flash('weight'); this.L.say(T.creep); return true; } if (id === 'booster' && S.full && X.ready && m !== 'm4') { Y.signs.flash('push'); this.L.shout('Hup!', 'good small', 1.2); this.L.say(T.hup); return true; }
    if (m === 'm8' && id === 'engine_v' && !this.seen('bell')) { this.soon(() => this.bell(), 0.7); this.L.say(Y.didWords(id)); return true; } if (m === 'm12' && id === 'lander' && !this.seen('flop')) this.soon(() => this.flop()); return false;
  }

  // m5: the new engine is tried out at once. Without a tank it only clicks; with one it roars.
  cough(q, wet) {
    const Y = this.yard, L = this.L, w = T[wet ? 'wet' : 'dry']; let a = 0; this.play({ update: t => {
      if (a < 1 && t > 0.35) { a = 1; L.play('tick', 0.6, 0.8); L.play('spark', 0.6, 1); } if (a < 2 && t > (wet ? 0.6 : 0.85)) { a = 2; if (wet) { L.play('ignition', 0.55, 1.1); L.play('rocket', 0.3, 1.1); L.shout('Brrrm!', 'good small', 1.2); } else { L.play('backfire', 0.35, 1.4); L.play('puff', 0.4, 1.3); L.shout('Pfft!', 'bad small', 1.3); for (let i = 0; i < 9; i++) { const c = i / 9 * 6.28; Y.puff(V.set(Math.cos(c) * 0.5, DECK + 0.05, Math.sin(c) * 0.5), Math.cos(c) * 2.2, 0.1, Math.sin(c) * 2.2, 0.2, 0.9, '#b9bfc8', 2); } } const n = Y.stack.next; L.say(w[1] + (wet && n ? ` ${Y.nextWords(n.want)}` : '')); }
      if (wet) { const k = smooth((t - 0.6) / 0.12) * smooth((1.45 - t) / 0.3); for (const f of q.flames) f.set(k * 0.85, 1, Y.t); if (k > 0.05) { Y.rig.shake = Math.max(Y.rig.shake, 0.45 * k); Y.stack.qv -= 0.02 * Math.sin(t * 60); if (Math.random() < 0.5) { const c = Math.random() * 6.283, v = 8 + Math.random() * 6; Y.puff(V.set(Math.cos(c) * 2.4, DECK - 0.7, Math.sin(c) * 2.4), Math.cos(c) * v, 0.5, Math.sin(c) * v, 0.45, 1, '#ffffff', 2.3); } } } return t > 2;
    }, end: () => { for (const f of q.flames) f.set(0, 1, 0); } }); L.say(w[0]); return true;
  }

  // m6: what to do with the empty half? Both ways are tried on the rocket that has just been built: the same kind of engine, the same full tank, once with the
  // empty half along and once without it. The speed each way wins comes from the rocket equation, as in the flight, and the grey arrow shows the weight.
  stage() {
    const Y = this.yard, S = Y.stack, X = Y.X, [a, b] = X.stages, i = S.cells.findIndex(c => c.has?.id === 'decoupler'), fire = c => c.map(q => q.has).find(q => q && PARTS[q.id].engine), low = fire(S.cells.slice(0, i)), e = fire(S.cells.slice(i + 1)); if (i < 0 || !low || !e || !b?.lit || X.stages.length !== 2 || S.cells.some(c => !c.has)) return Y.talk(null);
    const ve = PARTS[b.main.id].engine.ve, m = { carry: b.m + a.dry, drop: b.m }, won = {}; for (const k in m) won[k] = Math.round(ve * Math.log(m[k] / (m[k] - b.fuel))); this.two = { i, low, e, m, won, X, a, b, done: [] }; this.arrows('carry'); this.other(T.stage);
  }
  // Rings on the ways that are still to be tried: the lower half, and the ring that lets go.
  other(q) {
    const Y = this.yard, S = Y.stack, D = this.two, ring = S.cells[D.i], at = { carry: new THREE.Vector3(0, DECK + ring.y * 0.42, 1.1), drop: new THREE.Vector3(0, DECK + ring.y + 0.17, 1.1) }, side = { carry: 'l', drop: 'r' }, left = ['carry', 'drop'].filter(k => !D.done.includes(k)); this.raise = 5.2; Y.refit(0.9);
    this.ask(q, left.map(k => ({ id: k, label: T.stageWay[k], at: at[k], side: side[k] })), id => this.half(id), c => { const n = S.cells.indexOf(c), id = n < D.i ? 'carry' : 'drop'; return n < 0 ? null : left.includes(id) ? id : left[0]; }, true);
  }
  // The two arrows and the speed card for one of the ways: the same push, more or less to carry.
  arrows(id) { const Y = this.yard, D = this.two, { X, a, b } = D; Y.arrows({ ...X, push: b.push(600), weight: D.m[id] * G0 }); Y.page.setSpeed({ ...X, stages: [a, { ...b, dv: D.won[id] }], speed: X.speed - b.dv + D.won[id] }, X.need); }
  half(id) {
    const Y = this.yard, L = this.L, S = Y.stack, D = this.two, carry = id === 'carry', q = carry ? D.low : D.e, won = D.won[id], high = 4.9 * won / D.won.drop, top = S.items.reduce((h, o) => Math.max(h, o.cell.y + o.size.top), 0), y0 = () => DECK + (carry ? 0 : S.cells[D.i].y + 0.35), nose = new THREE.Vector3(); let a = 0, most = 0;
    this.play({ update: t => {
      if (a < 1 && t > 0.75) { a = 1; this.arrows(id); Y.signs.flash('weight'); if (!carry) { L.play('decouple', 0.65); L.play('puff', 0.4, 1.3); L.shout('Let it go!', 'good small', 1.4); for (let j = 0; j < 14; j++) { const c = j / 14 * 6.283; Y.puff(V.set(Math.cos(c), y0(), Math.sin(c)), Math.cos(c) * 4.5, 0.2, Math.sin(c) * 4.5, 0.2, 0.7, '#ffffff', 2.2); } } } if (a < 2 && t > 1.1) { a = 2; L.play('ignition', 0.4, carry ? 1 : 1.3); L.speed.classList.add('upper'); }
      const k = smooth((t - 1.05) / 0.2) * smooth((4.7 - t) / 0.35), rise = smooth((t - (carry ? 1.1 : 0.75)) / 1.5) * (1 - smooth((t - 3.6) / 1.15)), y = high * rise + 0.05 * Math.sin(t * 7) * k * (carry ? rise : 1); S.lift = { i: carry ? -1 : D.i, y }; for (const f of q.flames) f.set(k * (carry ? 0.85 : 0.62), 1, Y.t); L.loop('rocket', (carry ? 0.3 : 0.22) * k, carry ? 1 : 1.35, 0.1);
      if (carry && k > 0.1 && y < 1.6 && Math.random() < 0.4) { const c = Math.random() * 6.283, v = 7 + Math.random() * 5; Y.puff(V.set(Math.cos(c) * 2.2, DECK - 0.7, Math.sin(c) * 2.2), Math.cos(c) * v, 0.4, Math.sin(c) * v, 0.4, 0.9, '#ffffff', 2.2); }
      most = Math.max(most, high * rise); if (t > 1.1) { nose.set(0, DECK + top + most - (carry && innerWidth <= 700 && innerHeight < 430 ? 0.55 : 0), 0.4)   /* a hair lower in low windows, or the two labels touch */; L.tag(`won-${id}`, `+${Math.round(won * most / high)} m/s`, nose, { side: carry && innerWidth > 700 ? 'l' : 'r', col: carry ? '#c9d3de' : '#ffd35c' }); }
      if (a < 3 && t > 2.7) { a = 3; L.say(T.stageWon[id](won)); } if (a < 4 && t > 4.75) { a = 4; Y.thud(y0(), 0.5); S.hit(500); } if (t > 6.2) { D.done.push(id); this.stop(true); if (D.done.length < 2) this.other(T.stageNext[id]); else { this.mark('stage'); this.arrows('drop'); L.play('checkpoint', 0.5); L.say(T.stageSay(D.won)); this.play({ update: s => { if (s > 6.5) { this.stop(); Y.talk(null); } return false; } }, true); this.raise = 5.2; } } return false;
    }, end: () => { S.lift = null; for (const f of q.flames) f.set(0, 1, 0); L.loop('rocket', 0, 1, 0.2); L.speed.classList.remove('upper'); Y.fitT = 0; } }, true); this.raise = 5.2; L.say(T.stageGo[id]);
  }

  // m7: only a breeze, but the glass is afraid of it.
  breeze(q) {
    const Y = this.yard, L = this.L, y = DECK + q.cell.ty + 0.9, u = { uK: { value: 0 } }, air = L.fx.add(new Flecks(L.fx, { glsl: BREEZE, uniforms: u, size: [16, 14], life: 4, len: 0.05, width: 0.045, alpha: 0.7, tint: '#ffffff', px: 1.3, born: `return vec3(first ? -14.0 + r.x * 24.0 : -14.0 + r.x * 2.0, ${y.toFixed(1)} + (r.y - 0.45) * 5.0, 1.0 + (r.z - 0.5) * 5.0);`, gone: 'p.x > 10.0' })); air.mesh.visible = false; let a = 0, next = 0.75;
    this.play({ update: t => {
      const k = smooth((t - 0.5) / 0.4) * smooth((2.5 - t) / 0.7); u.uK.value = k; air.mesh.visible = k > 0.03; air.d.uAlpha.value = 0.7 * k; L.loop('wind', 0.45 * k, 1.1, 0.1); if (q.state === 'stack') { q.g.quaternion.setFromAxisAngle(Z, -0.05 * k + 0.05 * k * Math.sin(t * 34)); q.g.position.x += 0.03 * k * Math.sin(t * 41); }
      if (t > next && t < 2.3) { next = t + 0.1 + Math.random() * 0.13; L.chime([1568, 1760, 2093, 2349, 2637][Math.floor(Math.random() * 5)], 0.07 * k, 0.7); } if (a < 1 && t > 0.9) { a = 1; L.shout('Brrr!', 'bad small', 1.3); L.say(T.breeze[1]); } return t > 2.8;
    }, end: () => { L.fx.remove(air); L.loop('wind', 0, 1, 0.2); } }); L.say(T.breeze[0]); return true;
  }

  // m8: a ring on the huge bell. Inside, the player climbs with it and sees for himself what it is good for.
  bell() {
    const Y = this.yard, c = Y.stack.cells.find(q => q.has?.id === 'engine_v'); if (!c) return; const at = new THREE.Vector3();
    this.ask(T.bell, [{ id: 'in', label: 'Look inside', at: () => at.set(0, DECK + c.y + 0.6, 1.2), side: 'r' }], () => { this.mark('bell'); Y.lookIn('engine_v'); }, q => q === c ? 'in' : null); this.near(3.4, DECK + c.y - 2.6, DECK + c.y + 4.4);
  }

  // m12: a parachute where there is no air. The ring sits on the one on the train; it is tried out on the Moon first, and on the Earth after that.
  flop() {
    const Y = this.yard, tr = Y.train, w = tr.wagonOf('chutepack'), q = tr.next('chutepack'); if (!q) return; const at = new THREE.Vector3(); tr.roll(w.i, 9);
    this.ask(T.flop, [{ id: 'moon', label: 'Try it on the Moon', at: () => at.copy(q.g.position).setY(q.g.position.y + (q.size.foot + q.size.top) / 2), side: 't' }], () => { this.mark('flop'); Y.lookIn('chutepack', 'moon'); }, p => p.id === 'chutepack' ? 'moon' : null); this.near(4.6, tr.y(0) - 0.35, 6.4, 22.4, 50);
  }

  update(dt) {
    const Y = this.yard; if (this.later && Y.mode === 'build' && !Y.work.busy && !Y.helping && (this.later.t -= dt) < 0) { const f = this.later.fn; this.later = null; f(); }
    const q = this.asking; if (q && (q.t += dt) > 15) { if (q.show) this.L.choose(this.L.spots[0].spot.id); else { this.stop(); Y.talk(null); } } const a = this.act; if (!a) return; a.t += dt; if (a.update(a.t, dt) && this.act === a) this.stop();
  }
  dispose() { this.later = this.asking = this.two = null; const a = this.act; this.act = null; a?.end?.(); }
}
