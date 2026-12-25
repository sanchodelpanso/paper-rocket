// The garage: the place where the game opens and where every lesson happens. It runs main.js's state 'garage': the world is drawn as in
// flight, only the camera, the sun's shadow map and the cards belong to it.
//   arrive()   the camera glides in through the doors to the parked machine
//   hub        the machine floats apart; the parts that glow are doors into lessons (hub.js)
//   open(id)   a lesson on the stage in front of the machine (lesson.js, lessons/<id>.js)
//   paper      the paper plane that leads from the opening film to here (lessons/paper.js) and ends in home()
//   last       the evening after the last mission (lessons/last.js), the end of the story
//   globe      why the jet reaches San Francisco and the racer does not (lessons/globe.js), the jet's story before its engine; ends in globed()
//   prop       its propeller (lessons/propeller.js), the story's way from the tail to the engine; ends in propelled()
import * as THREE from 'three';
import { Stage } from './stage.js';
import { Rig } from './rig.js';
import { Lesson } from './lesson.js';
import { garageMatrix } from './place.js';
import { room, indoor } from './room.js';
import { BAYS, bayOf, shopOf } from './machines.js';
import { Hub, stepIn } from './hub.js';
import { progress } from '../game/progress.js';
import { STEPS, stepOf, nextOf } from '../game/steps.js';
import { Curtain } from './curtain.js';
import { narrator } from '../story/narrator.js';

const COSY = 2.2;   // how bright the garage is in the classic look

const LESSONS = { paper: () => import('./lessons/paper.js'), prop: () => import('./lessons/propeller.js'), globe: () => import('./lessons/globe.js'), tunnel: () => import('./lessons/wing.js'), steer: () => import('./lessons/steer.js'), piston: () => import('./lessons/engine.js'), jet: () => import('./lessons/jet.js'), solid: () => import('./lessons/solid.js'), liquid: () => import('./lessons/liquid.js'), vacuum: () => import('./lessons/vacuum.js'), ion: () => import('./lessons/ion.js'), last: () => import('./lessons/last.js') };
const HOUR = 17.5;   // a late sunny afternoon: the light in the garage unless a lesson asks for another (hour)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const hasLesson = id => !!LESSONS[id] && !!stepOf(id);

export class Garage extends Stage {
  // parts: { renderer, canvas, scene, camera, looks, sound, assets, cards, toggleSound, onExit(where, id), world }
  constructor(parts) {
    super(parts); this.speaker = 'beto'; this.frameOf(garageMatrix()); this.rig = new Rig(this.camera, this.M); this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.root.matrix.copy(this.M); this.root.visible = false; this.scene.add(this.root);
    this.cosy = new THREE.AmbientLight('#ffc08a', 0); this.root.add(this.cosy);   // the lamps' warm light for the classic look; the painted one has its own (room.js)
    this.near = 0.08; this.box = 12.5; this.focus = new THREE.Vector3(0, 2.5, 0).applyMatrix4(this.M); this.curtain = new Curtain(this.root); this.curtain.onShut = () => this.seeMachine(); this.bays = {}; this.machine = this.racer = null; this.front = new THREE.Group(); this.front.matrixAutoUpdate = false; this.front.matrix.copy(this.M); this.scene.add(this.front); this.gate = { k: 0, to: 0, sec: 2, leaves: [] }; this.clock = { now: HOUR, to: HOUR, v: 1 };
    this.model('garage_doors').then(d => { if (!d) return; this.front.add(d.root); this.gate.leaves = [1, 2, 3, 4].map(i => ({ o: d.nodes[`door_${i}`], a: d.nodes[`door_${i}`]?.position.x, b: i < 3 ? -7.5 : 7.5 })).filter(l => l.o); });   // the doors belong to the building and are seen from outside too
  }

  // What stands in the garage: its things and the lamps.
  load() { return this.house ||= this.model('garage_in').then(inn => { if (inn) { this.root.add(inn.root); this.hoist = inn.nodes.hoist; for (let i = 1; i <= 5; i++) { const l = inn.nodes[`lamp_${i}`]; if (l) room.uLamp.value[i - 1].set(l.position.x, l.position.y, l.position.z, 1); } } }); }
  // The machine in the middle of the hall (machines.js). step: what it is made ready for (a rocket is put together for its flight).
  async bay(id, step) {
    const key = id === 'rocket' ? `rocket:${shopOf(step)}` : id; this.want = key; const M = await (this.bays[key] ||= BAYS[id].load(this, step).catch(e => { console.error('no machine', key, e); return null; })); if (this.want !== key || this.machine === M) return M;
    if (this.machine) { this.machine.open(false, 0.01); this.machine.pose(0.02); this.machine.root.visible = false; this.machine.pose(0); } this.machine = M; if (id === 'racer') this.racer = M; if (M) { this.root.add(M.root); M.repaint(); M.pose(0); } if (this.hoist) this.hoist.position.x = id === 'racer' ? 7.2 : -7.2;   /* out of the way of the camera */
    this.seeMachine(); return M;
  }
  // The step the garage gets ready for: the one asked for, the one after the lesson the player comes from, or the next of the journey.
  stepFor({ step, bay, from }) {
    if (step) return stepOf(step); if (from === 'globe') bay = 'jet'; if (bay) return stepIn(bay); const f = from && stepOf(from); if (!f) return progress.next() || stepIn('racer'); if (!progress.done(from)) return f;
    return f.ch === 1 ? STEPS.filter(s => s.ch === 1 && s.kind === 'lab').find(s => !progress.done(s.id)) || stepIn('racer') : nextOf(from) || f;
  }
  // Has the player never seen the machine of this step?
  unseen(id) { return !progress.d.seen[`bay:${bayOf(stepOf(id))}`]; }
  seeMachine() { if (this.machine) this.machine.root.visible = !this.clear && !this.curtain.shut; }
  // The time of day in here. With sec the sun runs there, as in a film played fast.
  hour(h = HOUR, sec = 0) { const c = this.clock; c.to = h; c.v = Math.abs(h - c.now) / Math.max(sec, 0.01); if (sec <= 0 && c.now !== h) { c.now = h; this.setHour?.(h); } }
  // The sliding doors: 0 shut, 1 open.
  doors(to, sec = 2) { if (to !== this.gate.to && this.active) { this.sound.play('servo', 0.3, 0.55); this.gate.sec = sec; } this.gate.to = to; if (sec <= 0) { this.gate.k = to; this.gate.set = false; } }
  swing(dt) { const g = this.gate; if (g.k !== g.to || !g.set) { g.set = g.leaves.length > 0; g.k = g.to > g.k ? Math.min(g.to, g.k + dt / Math.max(g.sec, 1e-3)) : Math.max(g.to, g.k - dt / Math.max(g.sec, 1e-3)); const e = g.k * g.k * (3 - 2 * g.k); for (const l of g.leaves) { l.o.position.x = l.a + (l.b - l.a) * e; l.o.updateMatrixWorld?.(true); } } }
  // Everything the garage needs, ahead of time.
  prepare() { const S = this.stepFor({}); this.load(); if (!this.active) this.bay(bayOf(S), S.id); if (bayOf(S) === 'racer') narrator.load(); else narrator.load({ jet: ['globe', 'jet', 'jtgo'], rocket: ['solid', 'sogo', 'liquid', 'lqgo', 'vacuum', 'vago'], probe: ['ion', 'iogo'] }[bayOf(S)]); }
  // The end of the paper plane's flight, or of the patience for it: on to the machine. Who knows her already and only wanted to see the film again goes back to the map. keep: the paper plane, which stays lying on the floor.
  home({ keep = null, skipped = false } = {}) {
    if (this.lesson?.id !== 'paper') return; progress.seen('opening'); if (progress.done('tunnel')) return this.exit('map'); const first = !progress.seen('garage'); if (keep) { this.litter = keep; this.root.add(keep); }
    if (skipped) { return this.wipe(() => this.hub({ first })); } return this.hub({ first, sec: 2.6, wait: 0.4 });
  }
  // The end of the propeller, or "Skip": back to the racer, whose engine is next.
  propelled() { if (this.lesson?.id !== 'prop') return; progress.seen('prop'); return this.openHub({ from: 'prop', wait: 0.4 }); }
  // The end of the globe, or "Skip": to the jet, whose engine is next.
  globed() { if (this.lesson?.id !== 'globe') return; progress.seen('globe'); return this.openHub({ from: 'globe', bay: 'jet', wait: 0.4 }); }
  // In from outside, in one move: from wherever the camera is, over the strip, through the doors, to the racer.
  async arrive({ first = false } = {}) {
    this.enter(); this.clear = false; const S = this.stepFor({}); await Promise.all([this.load(), this.bay(bayOf(S), S.id)]); if (!this.active) return; this.seeMachine(); const c = this.camera, P = c.position.clone().applyMatrix4(this.inv), A = c.getWorldDirection(new THREE.Vector3()).transformDirection(this.inv), far = P.length() > 260; if (far) P.set(34, 16, 62); A.multiplyScalar(far ? 0 : P.length()).add(far ? new THREE.Vector3(0, 3, 0) : P); this.doors(0, 0); setTimeout(() => this.active && this.doors(1, 2.6), 900);
    const tall = innerWidth < innerHeight, H = this.lesson = new Hub(this, { first: first || !progress.seen(`bay:${bayOf(S)}`), step: S.id, wait: first ? 0.5 : 0.15 }), d = tall ? 1.5 : 1; window.__lesson = H; this.rig.film([[0, P.toArray(), A.toArray(), c.fov], [2.7, [9 * d, 4.6, 27 * d], [1, 2.6, 0], 46], [4.4, tall ? [2.6, 3.0, 16] : [4.6, 3.1, 13.5], [0.2, 2.1, -1], tall ? 58 : 48], [6.4, tall ? [3.4, 4.0, 9.2] : [5.4, 4.0, 9.7], [0, 2.35, -0.2], tall ? 70 : 52]], H.view(), 2.4); this.rig.indoors = true;
  }
  // The garage itself. from: the lesson the player comes back from.
  openHub(o = {}) { return this.lesson && !(this.lesson instanceof Hub) ? this.wipe(() => this.hub(o)) : this.hub(o); }
  async hub(o) { this.enter(); this.close(); const S = this.stepFor(o), b = bayOf(S); await Promise.all([this.load(), this.bay(b, S.id)]); if (!this.active || this.lesson) return; this.hour(HOUR, 2.2); this.clear = false; this.seeMachine(); this.doors(1, 0); this.rig.indoors = true; this.speaker = 'beto'; this.phone = false; const H = this.lesson = new Hub(this, { ...o, step: S.id, first: !progress.seen(`bay:${b}`) && !o.from }); window.__lesson = H; this.rig.resize(innerWidth, innerHeight); this.rig.go(H.view(), o.sec ?? (o.from ? 2.2 : 0)); this.assets?.play?.('lab', this.sound.ctx); return H; }
  // Another scene: the picture of the old one stays in front, drifts on and melts away (view/melt.js). o.at: a place in the garage it grows towards.
  wipe(fn, o = {}) { const p = o.at?.isVector3 && this.screen(o.at); return this.melt.ask(fn, { ...o, at: p && p.z < 1 ? [clamp(p.x / innerWidth, 0, 1), clamp(p.y / innerHeight, 0, 1)] : undefined }); }

  enter() { if (this.active) return; this.active = true; this.clock.now = this.clock.to = HOUR; this.root.visible = true; room.uRoom.value = 1; room.uRoomM.value.copy(this.inv); document.body.classList.add('in-garage'); }
  leave() { this.close(); this.tidy(); this.machine?.open(false, 0.01); this.machine?.pose(0.02); this.doors(0, 0); this.swing(0); this.curtain.hide(); this.active = false; this.root.visible = false; room.uRoom.value = room.uBack.value = 0; indoor.beam = 1; document.body.classList.remove('in-garage'); this.canvas.style.cursor = ''; }
  // opts.still: is this lesson still wanted once everything for it is there?
  async open(id, opts = {}) {
    this.enter(); this.close(); this.tidy(); this.doors(1, 0); this.load(); const def = opts.def || (await LESSONS[id]()).default; if (!def.clear) { await this.bay('racer'); this.machine?.open(false, 1.2); } const need = await Promise.all((def.models || []).map(n => this.model(n))); if (opts.sec > 0.1) await this.melt.ask(() => {}, { grow: 0.02, sec: 0.5 });   /* the things of the lesson come in softly */
    if (opts.still && !opts.still()) return null; if (def.clear) this.machine?.open(false, 0.01); this.speaker = def.speaker || 'beto'; this.phone = !!def.phone; const L = this.lesson = new Lesson(this, id, def, opts); L.models = Object.fromEntries((def.models || []).map((n, i) => [n, need[i]])); this.hour(def.hour, opts.sec ? 2.2 : 0.8); this.clear = !!def.clear; this.seeMachine();
    this.rig.resize(innerWidth, innerHeight); if (def.view) this.rig.go(def.view, opts.sec ?? 0); L.machine = def.build(L) || {}; if (typeof window !== 'undefined') window.__lesson = L; this.assets?.play?.(def.music || 'lab', this.sound.ctx); return L;
  }
  tidy() { const p = this.litter; if (!p) return; this.litter = null; p.removeFromParent(); p.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); }
  reopen(id) { return this.wipe(() => this.open(id, { again: true, sec: 0.01 })); }
  // Where the player is, for the save (game/saves.js): a lesson, or the garage itself.
  at() { const L = this.lesson; return !L ? undefined : L instanceof Hub ? { k: 'go', id: 'garage' } : { k: 'go', id: L.id }; }
  close() { if (!this.lesson) return; this.lesson.dispose(); this.lesson = null; this.ptr = null; this.curtain.draw(false, 1.1); this.near = 0.08; this.box = 12.5; this.focus.set(0, 2.5, 0).applyMatrix4(this.M); this.rig.indoors = false; }
  exit(where) { const id = this.lesson?.id; if (!where && id === 'paper') return this.home({ skipped: true }); if (!where && id === 'last') where = 'map'; if (!where && this.lesson && !(this.lesson instanceof Hub)) return this.openHub({ from: id, wait: 0.9 }); this.close(); this.onExit(where || 'title', id); }
  // What the player reads at the end of a lesson: medals, how it went, and the one thing to remember.
  lessonDone(L, again) { L.endCard({ next: () => this.openHub({ from: L.id, wait: 0.9 }), again }); }

  resize(w, h) { this.rig.resize(w, h); if (this.lesson) this.lesson.lay = 0; }
  frame(dt, t) { const k = this.clock; if (k.now !== k.to) { const d = k.v * dt; k.now = Math.abs(k.to - k.now) <= d ? k.to : k.now + Math.sign(k.to - k.now) * d; this.setHour?.(k.now); } this.rig.update(dt); this.swing(dt); this.curtain.update(dt); this.machine?.pose(dt); const L = this.lesson; if (L) { L.frame(dt); if (this.lesson === L) { L.fx.settle(); L.place(dt); } } this.light(dt); }
  // What the painted look has to know about the sun in here (room.js).
  light(dt) {
    const s = room.uRoomSun.value.copy(this.world.sunDir).transformDirection(this.inv), f = this.v.copy(this.focus).applyMatrix4(this.inv), k = this.gate.k, open = 6 * k * k * (3 - 2 * k), P = this.rig.here; room.uRoomBox.value.set(f.x, f.y, f.z, this.box); room.uRoomOpen.value = open;
    const inside = P && Math.abs(P.x) < 9 && Math.abs(P.z) < 8 && P.y < 8.6; const A = this.rig.aim, into = inside || (A && Math.abs(A.x) < 9.5 && Math.abs(A.z) < 8.4 && A.y < 8.6 && P.z < 26); this.cosy.intensity += ((into && this.looks.name !== 'anime' ? COSY * (1 - 0.6 * room.uBack.value) : 0) - this.cosy.intensity) * Math.min(1, dt * 5);
    let see = 1; if (inside) { const u = (8 - P.z) / Math.max(s.z, 1e-3); see = s.z > 0.03 && Math.abs(P.x + s.x * u) < open && P.y + s.y * u < 4.9 ? 1 : 0; } indoor.beam += (see - indoor.beam) * Math.min(1, dt * 5); room.uBack.value += ((this.lesson?.dark || 0) - room.uBack.value) * Math.min(1, dt * 2.4);
  }
}
