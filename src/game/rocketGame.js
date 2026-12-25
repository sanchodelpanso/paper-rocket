// Rocket flights on screen: takes the stack from the workshop, runs a Flight (flight.js), and shows it: launch site, rocket,
// smoke, camera, sounds, dashboard, result cards. main.js calls update → syncClock → (world, sky) → draw every frame.
import * as THREE from 'three';
import { Flight, PARTS, R, D2R, clampN, m0, worldOfSpace, len, dot, mul, sub, unit, cross } from './flight.js';
import { MORNING, FLIGHTS, flightFor } from './rocketMissions.js';
import { BUILDS } from '../sim/parts.js';
import { stepOf, nextOf, EVENING } from './steps.js';
import { album } from './album.js';
import { backInto, snapRocket } from './saves.js';
import { space } from '../sim/celestial.js';
import { clamp, smooth, heightDir, WATER } from '../sim/planet.js';
import { qRot } from '../sim/vec.js';
import { RM, moonHeight, moonState, ofMoon } from '../sim/moon.js';
import { AIR } from '../sim/size.js';
import { Pad, EAST, SOUTH } from '../view/pad.js';
import { loadRocketParts, RocketView } from '../view/rocketView.js';
import { paintRocket } from '../view/paint.js';
import { paintOf } from './paints.js';
import { FlightCam } from '../view/flightCam.js';
import { StormClouds, WindStreaks, WindBand, AirLumps } from '../view/hazards.js';
import { Feelers } from '../view/feelers.js';
import { SeaRing } from '../view/seaRing.js';
import { DrumBoats } from '../view/drumBoats.js';
import { DriftSet } from '../view/driftSet.js';
import { MoonSet } from '../view/moonSet.js';
import { PebbleSet } from '../view/pebbleSet.js';
import { SkySet } from '../view/skySet.js';
import { ForceArrows3d } from '../view/fx3d.js';
import { plainMaterial } from '../view/chunks.js';
import { bendPoint } from '../view/bend.js';
import { gate, rehearse } from '../view/gate.js';
import { RocketHud } from '../ui/rocketHud.js';
import { gaugesOf, readings } from './readings.js';
import { WhyStage } from '../why/stage.js';
import { ALL, WHEN } from '../why/pages.js';
import { narrator } from '../story/narrator.js';
import { phone } from '../ui/phone.js';
import { book } from '../ui/book.js';

const SETS = { boats: DrumBoats, sky: SkySet, drift: DriftSet, moon: MoonSet, pebble: PebbleSet };
// The picture for the album: so many seconds after this event, or as soon as this is true.
const PICTURE = { m4: ['liftoff', 2.3], m6: ['stage', 0.9], m7: ['fairing', 0.8], m8: ['done', 0.8], m9: ['woke', 1.6], m12: ['flag', 1.6], m13: ['sample', 0.5] };
const BEST = { m5: f => (f.m.qTop = Math.max(f.m.qTop || 0, f.k.q)) > 0.6 * f.k.s.qMax && f.k.q < f.m.qTop * 0.985, m10: f => f.k.s.fiery && f.k.glow > 0.8 };
// Free flight borrows the questions of the mission it grew out of.
const bookOf = (id, ids = []) => { const has = p => ids.some(x => (x.id || x) === p); return id === 'own' ? (has('lander') ? 'm12' : has('capsule') ? 'm11' : 'm8') : { lander: 'm12', probe: 'm13' }[id] || id; };
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), M = new THREE.Matrix4(), HI = 900, LO = 860;   // heights where the rocket moves to the scene over the world, and back
const DUSK = new THREE.Color('#ffb070'), AIRY = new THREE.Color('#8fb7ea'), SEA = new THREE.Color('#5a80a8'), DARKSKY = new THREE.Color('#2a3040'), GREY = new THREE.Color('#d8cfc0'), BLUE = new THREE.Color('#8cc0ff'), vec = (a, o = new THREE.Vector3()) => o.set(a[0], a[1], a[2]);
export class RocketGame {
  constructor(o) {
    const { hud, ...rest } = o; Object.assign(this, rest); this.f = null; this.paused = false; this.spent = 0; this.shade = new THREE.Vector3(0, R, 0); this.bound = null; this.touch = 0; this.key = 0; this.real = 0; this.forces = false; this.shotT = 0; this.timers = [];
    const on = { act: () => this.press('act'), second: () => this.press('second'), point: m => this.f?.point(m), pause: () => this.pause(true), resume: () => this.pause(false), restart: () => { this.pause(false); this.fly(this.f.ids); }, workshop: () => this.workshop(), map: () => this.leave(), hasWorkshop: () => !this.def.vehicle, chip: id => this.chip(x => x.id === id), finish: () => { this.pause(false); this.f?.def.home(this.f); }, hasFinish: () => !!(this.free && this.f && !this.f.over && !this.f.k.s.clamp), forces: () => { this.forces = !this.forces; }, book: () => this.book(), sound: () => this.toggleSound(), quiet: () => this.sound.muted, tilt: v => { this.touch = v; }, hold: v => { this.held = v; }, throttle: v => { if (this.f) this.f.throttle = v; } };
    this.dash = new RocketHud({ coarse: this.coarse, on }); this.sides(); this.fcam = new FlightCam(this.camera, this.renderer.domElement); this.pad = new Pad(this.scene, this.models || {}); this.storm = new StormClouds(this.scene); this.wind = new WindStreaks(this.scene); this.band = new WindBand(this.scene); this.feelers = new Feelers(this.scene); this.ring = new SeaRing(this.scene); this.makeOver(); this.fr = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), fwd: new THREE.Vector3(1, 0, 0), side: new THREE.Vector3(0, 0, 1), nose: new THREE.Vector3(0, 1, 0), air: new THREE.Vector3(), eye: this.camera.position, place: (d, g) => this.place(d, g) };
    this.auto = typeof location !== 'undefined' && new URLSearchParams(location.search).has('auto');
  }
  // Two stages of their own in the same world: the "Why?" explanations (src/why) and the yard at the pad where rockets are built (src/yard).
  // While one is on, the flight stands still and the camera, the clock (time) and the shadows (focus, box) belong to it.
  sides() { const p = { game: this, renderer: this.renderer, canvas: this.renderer.domElement, scene: this.scene, camera: this.camera, looks: this.looks, world: this.world, sound: this.sound, assets: this.assets, cards: this.cards, progress: this.progress, toggleSound: () => this.toggleSound() }; this.why = new WhyStage(p); this.why.onClosed = () => { this.bookOpen = false; if (this.f) this.frame3(this.f); this.music(); }; this.yard = null; this.sideParts = p; }
  get side() { return this.why?.active ? this.why : this.yard?.active ? this.yard : null; }
  get box() { return this.side?.box || 80; }
  get near() { return this.side?.near || 0; }
  // The scene drawn over the finished picture of the world: the ship in thin air and space. Its own sun and earthlight.
  makeOver() {
    const s = this.over = new THREE.Scene(); this.lumps = new AirLumps(s); this.sun2 = new THREE.DirectionalLight('#fffaf2', 2.7); this.sun2.castShadow = true; this.sun2.shadow.mapSize.set(1024, 1024); const c = this.sun2.shadow.camera; c.left = c.bottom = -17; c.right = c.top = 17; c.near = 5; c.far = 140; this.sun2.shadow.bias = -0.0006; this.sun2.shadow.normalBias = 0.03; this.hemi2 = new THREE.HemisphereLight('#8fb7ea', '#5a80a8', 0.6); this.glow2 = new THREE.DirectionalLight('#8cc0ff', 0.6); this.fill2 = new THREE.DirectionalLight('#dfe9ff', 0.6); s.add(this.sun2, this.sun2.target, this.hemi2, this.glow2, this.glow2.target, this.fill2, this.fill2.target);
    const hide = plainMaterial(new THREE.MeshBasicMaterial({ colorWrite: false })); this.earth = new THREE.Mesh(new THREE.SphereGeometry(R - 25, 160, 100), hide); this.earth.renderOrder = -5; this.earth.frustumCulled = false; s.add(this.earth); this.cam2 = this.camera.clone(false);
  }

  // ---------- Opening and closing ----------
  open(id, opts = {}) {
    this.id = id; this.def = FLIGHTS[id]; this.opts = opts; this.free = opts.free || this.def?.free || null; this.step = stepOf(id) || null; if (!this.def) return void setTimeout(() => this.onExit('map'), 0);
    if (opts.calls) return this.phoneFirst(opts.calls).then(ok => { if (ok) { this.progress.seen(`call:${id}`); this.open(id, { ...opts, calls: null }); } });
    if (this.def.vehicle || opts.fly || this.auto) return this.fly(opts.ids || this.def.vehicle || this.stock, opts.from); return this.workshop();
  }
  // Before some flights the phone rings, out at the launch pad. True when all have been listened to (or hung up on), false when the player has gone somewhere else.
  async phoneFirst(ids) { this.stopFlight(); const token = this.token = {}, wait = s => new Promise(r => setTimeout(r, s * 1000)); this.still = false; this.waiting = this.ringing = true; space.t = MORNING; this.assets.play('lab'); await wait(0.9); for (const c of ids) { if (this.token !== token) return false; await phone.call(c); await wait(0.5); } if (this.token !== token) return false; this.ringing = false; return true; }
  get stock() { return (BUILDS[this.id] || BUILDS.m8).stack; }
  // Where the player is, for the save (saves.js): building, on the pad, or in the middle of the flight.
  at() {
    const f = this.f, here = { k: 'rocket', id: this.id, ids: this.ids, from: this.from || undefined }; if (!f || this.waiting || this.yard?.active) return { k: 'go', id: this.id }; if (f.result || f.over && !f.fail) return this.free ? { k: 'go', id: this.id } : { k: 'go', id: 'map' };
    if (f.fail || f.over) return f.m.leg > 0 || JSON.parse(f.saved || '{"m":{}}').m.leg > 0 ? { ...here, cp: f.saved } : here; if (f.k.s.clamp) return here; const s = snapRocket(f); return s ? { ...here, saved: s, cp: f.saved } : here;
  }
  // Back to the map; from a free flight to the shelf at the top of it.
  leave() { this.onExit(this.free ? 'shelf' : 'map'); }
  workshop(tip = null) {
    this.stopFlight(); return this.toYard(tip);
  }
  // The yard at the launch pad (src/yard/yard.js): the rocket is built where it will fly, and the camera glides from there into the countdown.
  async toYard(tip) {
    const token = this.token = {}, done = this.view ? null : this.dash.loading('Rolling out the parts…'); this.waiting = true;
    try { const [m] = await Promise.all([import('../yard/yard.js'), this.parts()]); this.yard ||= new m.Yard(this.sideParts); } catch (e) { console.error('no yard', e); done?.(); this.waiting = false; if (this.token === token) this.fly(this.stock); return; }
    done?.(); if (this.token !== token) return; this.waiting = false; this.sound.start(); this.sound.pause(false); this.assets.play('lab'); await this.yard.open(this.id, { free: this.free, tip, ids: this.free || tip ? this.built?.[this.id] : null, time: MORNING, onLaunch: ids => { (this.built ||= {})[this.id] = ids; this.fly(ids, null, true); }, onExit: () => this.leave() });
  }
  // The parts of the rocket, their paint and what draws them: loaded once.
  async parts() {
    if (!this.view) { const lib = await loadRocketParts(this.renderer); this.view = new RocketView(lib, this.scene, this.over); this.view.group.visible = false; this.arrows = new ForceArrows3d(this.scene); this.arrows2 = new ForceArrows3d(this.over); this.arrows2.group.traverse(o => o.isMesh && plainMaterial(o.material)); this.arrows.group.visible = this.arrows2.group.visible = false; }
    const paint = paintOf(this.progress.get('paint', 'red')); paintRocket(this.view.lib, paint); this.dash.wear(paint);
  }
  // glide: the camera comes over from where it is now (the yard).
  async fly(ids, from = null, glide = false) {
    this.stopFlight(); this.still = glide; album.drop(); const token = this.token = {}, to = this.opts?.at; if (to) this.opts.at = null; this.ids = ids; this.from = from; this.def = flightFor(this.id, ids); const done = this.view ? null : this.dash.loading('Rolling the rocket out to the pad…'); this.waiting = true;
    try { await this.parts(); } catch (e) { console.error('rocket parts', e); done?.(); return this.leave(); }
    try { await this.setFor(this.def.set); } catch (e) { console.error('scene', e); } if (this.token !== token) return done?.(); this.waiting = false; const at = this.progress.get('atMoon'), f = this.f = new Flight(this.def, ids, { from, free: this.free, known: !this.free && at?.v === 1 && at.id === this.id && this.progress.done(this.id) ? at.s : null }); f.record = this.progress.d.best.free?.[this.id]; f.on((t, d) => this.event(t, d)); this.view.reset(); this.view.setHigh(false); this.set?.open(f); this.frame3(f); this.view.update(f.k, this.fr, 0); this.pad.setRocket(ids.map(x => x.id || x), f.k.W.top); this.pad.want = 0; const u = this.def.up; this.storm.set(u?.clouds, (x, z, h) => f.place(x, z, h), this.fr.up, this.fr.fwd); this.band.set(u?.band, (x, z, h) => f.place(x, z, h), this.fr.fwd); this.feelers.hide();
    this.ahead(f); this.dash.open(`${this.free ? 'Free flight' : 'Mission ' + this.step.n} · ${this.def.title}`, this.keysText(), this.def.ship); this.bind(); this.fcam.active = true; this.fcam.drag = { az: 0, el: 0, z: 1 }; this.shotT = this.slip = 0; this.fcam.cut(this.shot()); if (glide) this.fcam.stay(0.05, 2.8, true); this.still = false; this.end = null; this.paused = false; this.landAz = null; this.sound.start(); this.sound.pause(false); this.music(); done?.(); this.lastPage = 0; if (to && backInto(f, to)) { this.settle = 8; return this.pause(true); }   // taken up again where he left it: it waits until he is ready
    if (f.k.s.clamp) this.later(() => { if (this.f === f && f.k.s.clamp && !f.count) this.moment('pad'); }, glide ? 4.4 : 2.2); else this.later(() => { if (this.f === f) this.moment('start'); }, 3.4);
  }
  keysText() { if (this.def.keys) return this.def.keys; const liquid = this.f.k.engine && PARTS[this.f.k.engine.id].engine.kind !== 'solid'; return `[A/D] Lean left / right${liquid ? ' · [W/S] Throttle' : ''} · [Space] The red button${this.free ? ' · [E] The white button · [,] [.] Slower, faster time' : ''} · Drag to look around · [M] Big chart · [V] Forces · [P] Pause${this.free ? ', finish' : ''}`; }
  // Things that belong to one mission only: a satellite and junk, the Moon, an asteroid.
  async setFor(name) { this.sets ||= {}; if (!name) return void (this.set = null); const s = this.sets[name] ||= new SETS[name](this); await s.load?.(this.view.lib); this.set = s; }
  stopFlight() { narrator.stop(); phone.hang(); this.ringing = false; this.set?.close(); this.held = 0; if (this.why.active) this.why.close(); if (this.yard?.active) this.yard.close(); this.token = null; this.f = null; this.timers.forEach(clearTimeout); this.timers = []; this.fcam.active = false; this.unbind(); this.dash.close(); this.view?.reset(); if (this.view) this.view.group.visible = false; this.storm.set(null); this.band.set(null); this.feelers.hide(); this.lumps.hide(); this.ring.set(null); this.wind.mesh.visible = false; if (this.arrows) this.arrows.group.visible = this.arrows2.group.visible = false; this.sound.quiet(); this.paused = false; this.waiting = false; }
  close() { this.stopFlight(); }
  resize(w, h) { this.aspect = w / h; this.why.resize(w, h); this.yard?.resize(w, h); if (this.f) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); } }
  later(fn, s) { this.timers.push(setTimeout(fn, s * 1000)); }
  music() { this.song = this.f?.k.alt > 1200 * AIR ? 'space' : 'flight'; this.assets.play(this.song); }

  // ---------- Keys ----------
  bind() {
    if (this.bound) return; const H = this.input.handlers, mine = { Space: () => this.press('act'), KeyE: () => this.press('second'), KeyM: () => this.dash.chartE.click(), KeyV: () => { this.forces = !this.forces; }, KeyP: () => this.pause(!this.paused), Escape: () => this.pause(!this.paused), KeyH: () => this.helpers(), KeyR: () => { if (!this.end) this.fly(this.f.ids); }, KeyI: () => this.book(), KeyC: null, KeyG: null, KeyF: null, KeyY: null, Enter: () => this.press('act'), Comma: () => this.warp(-1), Period: () => this.warp(1), KeyB: () => this.chip(x => x.key === 'B'), Pad0: () => this.press('act'), Pad2: () => this.press('second'), Pad9: () => this.pause(!this.paused), Pad3: () => this.helpers() };
    this.bound = {}; for (const k in mine) { this.bound[k] = H[k]; if (mine[k]) H[k] = mine[k]; else delete H[k]; }
  }
  unbind() { if (!this.bound) return; const H = this.input.handlers; for (const k in this.bound) { if (this.bound[k]) H[k] = this.bound[k]; else delete H[k]; } this.bound = null; }
  press(which) { const f = this.f; if (!f || this.paused || this.end) return; which === 'act' ? f.act() : f.second(); }
  // The small buttons over the big ones (free flight): how fast time runs, or another way to go.
  chip(which) { const f = this.f; if (!f || this.paused || this.end || this.bookOpen) return; const c = f.leg?.chips?.(f)?.find(which); if (c) { this.sound.play('click', 0.45); c.run(); } }
  helpers() { const f = this.f; if (!f) return; f.assist = !f.assist; f.k.s.assist = f.assist; f.say(f.assist ? 'Helpers on: the rocket holds the lean you leave it at, and will not swing across the wind.' : 'Helpers off: you steer it all by yourself.', 4); }
  warp(d) { const f = this.f; if (!f || !f.leg?.warp) return; const L = f.leg.warp(f) || [1]; let i = L.findIndex(x => x >= f.speedUp); if (i < 0) i = 0; f.speedUp = L[clamp(i + d, 0, L.length - 1)]; }
  pause(on) { if (!this.f || this.end || on === this.paused) return; this.paused = on; this.sound.pause(on); if (on) this.dash.pause(); else this.dash.closePause(); }
  controls(dt) {
    const f = this.f, K = this.input.keys, gp = this.input.readPad(), has = (...c) => c.some(x => K.has(x)); let want = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + this.touch + (gp?.roll || 0); this.input.wheel = 0; want = clamp(want, -1, 1); this.key += clamp(want - this.key, -dt * (want ? 6 : 12), dt * (want ? 6 : 12)); if (!this.auto) f.ctl.tilt = Math.abs(this.key) < 0.02 ? 0 : this.key;
    const up = (has('KeyW', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'Equal') ? 1 : 0) - (has('KeyS', 'KeyX', 'ArrowDown', 'Minus') ? 1 : 0) + (gp?.thr || 0); f.ctl.push = clamp(up, -1, 1); if (up && !this.auto) f.throttle = clamp(f.throttle + up * dt * 0.85, 0, 1); if (!this.auto) f.ctl.fire = this.held || has('Space', 'Enter') || gp?.act ? 1 : 0;
  }

  // The "Why?" pages (src/why): why things work the way they do. The flight waits while one is open.
  book(i = null) { const P = ALL[bookOf(this.id, this.ids)]; if (!this.f || this.end || this.paused || this.bookOpen || !P) return; this.bookOpen = true; this.f.hush(); this.touch = 0; this.sound.quiet(); this.why.open(P, Math.min(i ?? this.lastPage ?? 0, P.length - 1)); }
  // A quiet moment where a page helps: it opens by itself, but only the first time.
  moment(name) { const f = this.f, i = WHEN[this.id]?.[name]; if (i === undefined) return; if (f?.telling) return this.later(() => { if (this.f === f && !f.over) this.moment(name); }, f.telling.left + 0.4);   /* never into the middle of a sentence */ this.lastPage = i; const p = ALL[this.id][i]; if (this.auto || this.free || this.progress.d.seen['why:' + p.id] || this.progress.d.seen['auto:' + p.id]) return; this.progress.seen('auto:' + p.id); this.book(i); }

  // ---------- One frame ----------
  update(dt) {
    if (!this.paused && !this.side) narrator.tick(dt); this.spent = 0; const S = this.side, u = this.f?.def.up; if (S) { S.frame(dt); this.spent = dt; this.real += dt; if (S.active) this.shade.copy(S.focus); this.pad.update(this.camera, dt, this.real, null); if (this.f) this.dashboard(0); return dt; } if (!this.f) { if (this.waiting) this.idle(dt); return 0; } const f = this.f, k = f.k; if (this.paused && this.settle > 0) { this.settle--; dt = 0; } else if (this.paused || this.bookOpen) { this.dashboard(0); return 0; } this.real += dt; this.controls(dt); if (this.auto && !f.over) f.leg.auto?.(f);
    if (!this.end || this.end === 'showing') this.spent = f.advance(dt); this.frame3(f); const fr = this.fr, a = k.alt; this.slip = ((this.slip || 0) + (k.hop || 0)) * Math.exp(-dt * 1.7); k.hop = 0; (fr.eye ||= new THREE.Vector3()).copy(fr.pos).addScaledVector(fr.nose, -this.slip);   /* eye: what the camera looks at; the ship's middle jumps when parts leave it */ this.view.setHigh(this.view.high ? a > LO : a > HI || k.s.body === 'moon'); this.view.update(k, fr, dt); this.set?.update(f, fr, dt); this.smoke(dt); this.pad.update(this.camera, dt, this.real, a < 3000 && !k.s.clamp ? fr.pos : null); this.ring.set(k.s.body === 'earth' ? f.m.zone?.dir : null, 230); this.storm.visible = a < 1600; if (this.storm.visible) this.storm.update(dt, k.vUp < -2); this.wind.update(dt, fr.pos, a, fr.up, fr.fwd, fr.side, f.def.wind && !u?.band && !k.s.landed ? f.def.wind : null);
    if (u?.band) { this.band.update(this.spent, u.band.wind, a); if (a < LO && !this.view.high && !k.s.dead && k.vUp > -1) this.feelers.update(dt, fr, k.W.top - k.W.cm, k.gust ? 1 : 0); else this.feelers.hide(); } this.lumps.update(dt, fr, this.view.high && f.leg?.lumps?.(f) || []);
    if (this.shotT > 0) this.shotT -= dt; this.fcam.shake = this.rumble(dt); this.fcam.update(dt, fr, this.shotT > 0 ? this.special : this.shot(), a < 700 ? p => { const r = p.length(); return R + Math.max(WATER, heightDir(p.x / r, p.y / r, p.z / r)) + 1.3; } : null); if (!f.over && BEST[this.id]?.(f)) this.photo(this.id === 'm10' ? 0.6 : 0); this.arrowsNow(); this.noise(dt); this.dashboard(dt); if (this.song === 'flight' && a > 1300 * AIR) this.music(); return this.spent;
  }
  idle(dt) { this.real += dt; if (this.still) return; const p = this.pad.at(26, 7, 44); this.camera.position.copy(p); this.camera.up.copy(this.pad.at(0, 0, 0)).normalize(); this.camera.lookAt(this.pad.at(0, 12, 0)); this.pad.update(this.camera, dt, this.real, null); }
  syncClock() { const S = this.side; if (S) space.t = S.time - this.spent; else if (this.f) space.t = this.f.k.s.t - this.spent; }
  // Where the ship is in the world (Earth-fixed), and which way is up, forward and to the side.
  frame3(f) {
    const k = f.k, s = k.s, t = s.t, fr = this.fr, W = v => worldOfSpace(v, t), x = W(qRot(s.q, [1, 0, 0])), y = W(qRot(s.q, [0, 1, 0])), z = W(qRot(s.q, [0, 0, 1])); k.derive(); vec(W(s.r), fr.pos); fr.quat.setFromRotationMatrix(M.makeBasis(vec(x, V).clone(), vec(y, V2).clone(), vec(z, new THREE.Vector3()))); vec(y, fr.nose); vec(W(k.upNow), fr.up); vec(W(k.fwd), fr.fwd); fr.side.crossVectors(fr.fwd, fr.up); vec(W(k.air), fr.air); if (k.rho <= 0) fr.air.set(0, 0, 0); const o = k.debris.find(d => d.kind === 'payload'); const oo = o ? o.r : f.leg?.other?.(f); fr.other = oo ? vec(W(oo), this.otherAt ||= new THREE.Vector3()) : null; this.shade.copy(fr.pos); if (k.alt > 500) this.shade.normalize().multiplyScalar(R + 2);
  }
  place(d, g) { const t = this.f.k.s.t, W = v => worldOfSpace(v, t); vec(W(d.r), g.position); g.quaternion.setFromRotationMatrix(M.makeBasis(vec(W(qRot(d.q, [1, 0, 0])), V).clone(), vec(W(qRot(d.q, [0, 1, 0])), V2).clone(), vec(W(qRot(d.q, [0, 0, 1])), new THREE.Vector3()))); }
  // A place on the Moon (direction in its own axes, metres above its ground) in the world.
  moonAt(d, h = 0) { const M = this.f.k.M || moonState(this.f.k.s.t), l = RM + moonHeight(d) + h, q = ofMoon(M, d); return vec(worldOfSpace([M.p[0] + q[0] * l, M.p[1] + q[1] * l, M.p[2] + q[2] * l], this.f.k.s.t)); }
  // The ship changes to the scene over the picture high up, where all its shaders are others: draw it there ahead of time, a few dots wide in the corner, before the picture covers it (view/gate.js).
  ahead(f) {
    gate.ahead(() => {
      if (this.f !== f || this.view.high) return true; const c = this.cam2; c.position.copy(this.camera.position); c.quaternion.copy(this.camera.quaternion); c.near = 0.5; c.far = 90000; c.updateProjectionMatrix(); c.updateMatrixWorld();
      this.view.setHigh(true); try { return rehearse([this.over], () => this.looks.overlay(this.over, c, this.looks.anime ? { vac: 0 } : null, { x: 0, y: 0, w: 8, h: 8 })); } finally { this.view.setHigh(false); }
    });
  }
  // Draw what flies in thin air and space, in front of the finished picture.
  draw() { const S = this.side; if (S) S.draw?.(); else this.drawShip(); }
  drawShip() {
    if (!this.f || !this.view?.high) return; const c = this.cam2, m = this.camera, r = this.renderer, k = this.f.k, sun = V.copy(this.world.sunDir), up = this.fr.up, thick = clamp(k.rho / 0.35, 0, 1); c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.fov = m.fov; c.aspect = m.aspect; c.near = Math.max(0.5, Math.min(m.position.distanceTo(this.fr.pos), this.fr.other ? m.position.distanceTo(this.fr.other) : 1e9) * 0.02); c.far = 90000; c.updateProjectionMatrix(); c.updateMatrixWorld();
    const e = this.fr.pos.clone().normalize().dot(sun), dip = Math.sqrt(Math.max(0, 1 - (R / (R + Math.max(0, k.alt))) ** 2)), lit = smooth(-dip - 0.03, -dip + 0.05, e); this.lit = lit; this.sunOver = e + dip; this.sun2.position.copy(this.fr.pos).addScaledVector(sun, 70); this.sun2.target.position.copy(this.fr.pos); this.sun2.intensity = 2.75 * lit; this.sun2.color.set('#fffaf2').lerp(DUSK, (1 - smooth(-dip, -dip + 0.25, e)) * 0.7);
    const day = smooth(-0.25, 0.5, e); this.glow2.position.copy(this.fr.pos).addScaledVector(up, -40); this.glow2.target.position.copy(this.fr.pos); this.glow2.intensity = 0.95 * day * smooth(12000, 800 * AIR, k.alt) + 0.03; this.glow2.color.copy(BLUE); this.hemi2.color.copy(AIRY); this.hemi2.groundColor.copy(SEA); this.hemi2.position.copy(up); this.hemi2.intensity = 0.32 + 0.85 * thick * day; this.earth.visible = k.alt > 300; this.fill2.position.copy(m.position); this.fill2.target.position.copy(this.fr.pos); this.fill2.intensity = 0.85; if (k.s.body === 'moon') this.moonLight(k, sun); this.set?.before?.(c);   // a soft light from the camera, so the near side of the ship is never black
    this.looks.overlay(this.over, c, this.airNow(k, day)); this.set?.after?.(c);
  }
  // The same light for the painter (anime/glsl.js, airless): hard sun, deep shade, and the glow of the Earth or the Moon from below.
  airNow(k, day) {
    const P = this.looks.anime?.paint.space; if (!P) return null; const moon = k.s.body === 'moon', A = this.airs ||= { hub: new THREE.Vector3(), key: new THREE.Vector3(), shade: new THREE.Vector3(), low: new THREE.Vector3() }, lit = this.lit, warm = moon ? 0 : 1 - smooth(-0.05, 0.3, this.sunOver);
    A.vac = moon ? 1 : smooth(520 * AIR, 1300 * AIR, k.alt); A.key.copy(P.key).lerp(P.low, warm * 0.8).lerp(P.dark, 1 - lit); A.shade.copy(P.night).lerp(P.shade, moon ? 0.35 + 0.65 * lit : Math.max(day, 0.5 * lit)); A.low.copy(moon ? P.moon : P.earth).multiplyScalar(moon ? this.glowMoon : day * smooth(16000, 900 * AIR, k.alt));
    if (moon && k.M) A.hub.set(...worldOfSpace(k.M.p, k.s.t)); else A.hub.set(0, 0, 0); A.reach = Math.min(1, 70 / Math.max(1, this.camera.position.distanceTo(this.fr.pos))); return A;
  }
  // Near the Moon: no blue glow from below but bright grey ground, and dark behind it.
  moonLight(k, sun) {
    const lit = this.lit = this.set?.sunny?.(this.fr.pos, k.s.t) ?? 1, day = smooth(-0.15, 0.45, this.fr.up.dot(sun)) * smooth(5000, 200, k.moonAlt); this.glowMoon = day; this.sun2.intensity = 2.9 * lit; this.sun2.color.set('#fffaf2'); this.glow2.color.copy(GREY); this.glow2.intensity = 0.04 + 1.15 * day; this.hemi2.color.copy(DARKSKY); this.hemi2.groundColor.copy(GREY); this.hemi2.intensity = 0.3 + 0.75 * day; this.fill2.intensity = 0.55 + 0.3 * lit;
  }

  // ---------- Camera ----------
  shot() {
    const f = this.f, k = f.k, s = k.s, H = Math.max(9, k.W.top), own = f.leg?.shot?.(f, this), up = innerHeight > innerWidth, tall = up ? 1.5 : 1;
    if (own) return up ? { ...own, d: own.d * 1.35, ahead: own.aheadUp ?? (own.ahead || 0) * 0.35 } : own;   // held upright, the picture is narrow: stand farther back and look at the ship itself
    if (s.clamp) return { az: 33 + Math.sin(this.real * 0.16) * 7, el: 1.5, d: (H * 1.55 + 13) * tall, up: H * 0.06 + 1.5, ahead: 1.5, fov: 48, tau: 2.2 }; if (s.landed) { this.landAz ??= this.freeView(18 + H, 15); return { az: this.landAz + Math.sin(this.real * 0.22) * 9, el: 15, d: 18 + H, up: 0.5, fov: 48, tau: 2.6 }; }
    if (s.chute && k.agl < 40) { this.landAz ??= this.freeView(34, 12); return { az: this.landAz, el: 11, d: 32, up: 5, fov: 50, tau: 2 }; } if (s.chute) return { az: 24, el: k.agl < 60 ? 9 : 16, d: 34, up: 6.5, fov: 50, tau: 2.4 }; if (k.vUp < -1) return { az: 10, el: 30, d: 34, up: -4, fov: 52, tau: 1.8 };
    if (f.def.up?.clouds && k.alt < 590 * AIR) return { az: 4, el: -20, d: 69 * tall, up: up ? 19 : 11, ahead: up ? 3 : -2, fov: 56, tau: 1.5 }; const top = smooth(420 * AIR, 900 * AIR, k.alt), B = f.def.up?.band, sky = B ? smooth(90, 210, k.alt) * smooth(B.to - 60, B.from + 60, k.alt) : 0;   /* below a band of wind the camera looks up into it */ return { mix: 0, az: 8 + top * 14, el: 3 + top * 22 - sky * (up ? 29 : 19), d: (H * 1.7 + 21 + Math.min(14, k.speed * 0.07)) * tall, up: up ? 5 - top * 7 : -1.5 - top, ahead: 2, fov: 50, tau: 1.7 };   /* on a wide screen the ship stands a little above the middle, so that no card hides its fire */
  }
  // The direction (degrees from the side) from which nothing of the launch site hides the ship, nearest to the present one.
  freeView(d, el) {
    const fr = this.fr, a0 = this.fcam.now.az, p = new THREE.Vector3(); for (let i = 0; i < 24; i++) { const az = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 15, a = az * D2R, e = el * D2R; p.copy(fr.pos).addScaledVector(fr.up, Math.sin(e) * d + 0.5).addScaledVector(fr.side, Math.cos(e) * Math.cos(a) * d).addScaledVector(fr.fwd, Math.cos(e) * Math.sin(a) * d); if (!this.pad.hides(p, fr.pos)) return az; } return a0;
  }
  // A special shot for a few seconds.
  look(shot, secs) { this.special = { ...this.shot(), tau: 0.75, ...shot }; this.shotT = secs; }
  rumble(dt) { const k = this.f.k, s = k.s; const near = clamp(1 - k.agl / 170, 0, 1); return (s.on ? (k.flame || 0) * (0.25 + near * 1.2) * (0.25 + 0.75 * clamp(k.pa / 101325, 0, 1)) : 0) + smooth(0.72, 1.05, k.q / s.qMax) * 1.4 + (s.fiery ? clamp(k.glow || 0, 0, 1) * 1.1 : 0) + (this.jolt = Math.max(0, (this.jolt || 0) - 3 * dt)) * 3; }

  // ---------- Smoke, sound, arrows ----------
  smoke(dt) {
    const k = this.f.k, s = k.s, c = this.view.puffsLow, fr = this.fr; if (this.view.high || (!s.on && !k.boostF)) return; const h = s.clamp ? 0 : k.agl, str = clamp(k.flame || 0.5, 0, 1), solid = PARTS[k.engine?.id]?.engine.kind === 'solid' || k.boostF > 0, rnd = (a, b) => a + Math.random() * (b - a), u = this.pad;
    const at = k.at(k.W.bottom), pad = f => u.at(f[0], f[1], f[2], V); let n = (this.sN = Math.min(9, (this.sN || 0) + dt * 62 * clamp(1 - h / 62, 0, 1) * str * (this.coarse ? 0.6 : 1)));
    while (n >= 1) { n--; if (Math.random() < 0.55) { pad([rnd(9, 14), rnd(0.4, 1.6), rnd(-1.6, 1.6)]); V2.copy(EAST).multiplyScalar(rnd(9, 27)).addScaledVector(SOUTH, rnd(-7, 7)).addScaledVector(fr.up, rnd(1, 6)); } else { const a = Math.random() < 0.8 ? -rnd(0.1, 3.04) : rnd(0, 3.14), q = rnd(1.8, 3.4);   // mostly to the far side: the camera stands on the near one
        pad([Math.cos(a) * q, 3.5, Math.sin(a) * q]); const v = Math.sin(a) > 0 ? rnd(3, 7) : rnd(7, 17); V2.copy(EAST).multiplyScalar(Math.cos(a) * v).addScaledVector(SOUTH, Math.sin(a) * v).addScaledVector(fr.up, rnd(0.5, 3)); } c.spawn(V.x, V.y, V.z, V2.x, V2.y, V2.z, rnd(1.5, 2.7), rnd(3.6, 6.4), Math.random() < 0.3 ? '#efe9de' : '#ffffff', { grow: 2.7, drag: 1.15, up: [fr.up.x * 1.4, fr.up.y * 1.4, fr.up.z * 1.4], warm: 0.5 }); } this.sN = n;
    if (s.clamp) return; const gap = solid ? 2.1 : 3.4, thin = clamp((k.pa / 101325 - 0.02) * 3, 0, 1); this.sD = (this.sD || 0) + k.speed * this.spent; if (this.sD > 40) this.sD = 40; vec(worldOfSpace(at, s.t), V); const wind = this.f.def.wind?.(k.alt) || 0, back = V.addScaledVector(fr.nose, -(solid ? 5.5 : 6.5)).clone(); while (this.sD > gap) { this.sD -= gap; if (Math.random() > thin) continue; const p = back.clone().addScaledVector(fr.air, -this.sD / Math.max(20, k.speed) * 1), a = Math.random() * 6.283, w = rnd(0.4, 2); V2.copy(fr.air).multiplyScalar(0.12).addScaledVector(fr.fwd, Math.cos(a) * w).addScaledVector(fr.side, Math.sin(a) * w); c.spawn(p.x, p.y, p.z, V2.x, V2.y, V2.z, solid ? rnd(0.9, 1.4) : rnd(0.55, 0.9), solid ? rnd(2.8, 4.6) : rnd(1, 1.9), '#ffffff', { grow: solid ? 3.1 : 2.5, drag: 1.3, warm: 0.7, up: [fr.fwd.x * wind, fr.fwd.y * wind, fr.fwd.z * wind] }); }   // the trail drifts off with the wind
  }
  noise() {
    const k = this.f.k, s = k.s, S = this.sound, air = clamp(k.pa / 101325, 0, 1), ion = s.on && PARTS[k.engine?.id]?.engine.kind === 'ion', F = (s.on ? k.flame || 0 : 0) + (k.boostF ? 0.5 : 0), quiet = this.f.over === 'fail' ? 0 : 1; S.loopTo('rocket', ion ? 0 : Math.min(1, F) * (0.14 + 0.72 * Math.sqrt(air)) * quiet, 0.82 + 0.26 * Math.min(1, F), 0.12); S.loopTo('ion', ion ? 0.32 : 0, 1, 0.3); S.loopTo('wind', s.landed ? 0 : (clamp(k.q / (2400 * AIR), 0, 1) ** 0.6 * 0.42 + (k.gust ? 0.22 : 0)) * quiet, 0.75 + clamp(k.speed / 330, 0, 1) * 0.6 + (k.gust ? 0.25 : 0), 0.2); S.loopTo('plasma', s.fiery ? clamp(k.glow || 0, 0, 1) * 0.75 * quiet : 0, 0.9 + (k.glow || 0) * 0.2, 0.25); const low = clamp(1 - k.agl / 90, 0, 1) * (s.on ? 0 : 1); S.ambience(k.sea ? 0 : low * 0.8, low * (k.sea ? 1 : 0.35));
  }
  arrowsNow() {
    const k = this.f.k, s = k.s, hi = this.view.high, A = hi ? this.arrows2 : this.arrows, B = hi ? this.arrows : this.arrows2; B.group.visible = false; A.group.visible = this.forces && !s.landed && !this.f.over; if (!A.group.visible) return; const g = (s.body === 'moon' ? 1.62 : 9.81 * (R / k.rl) ** 2) * k.W.m, n = this.fr.nose, a = this.fr.air, d = a.length() || 1, D = k.q * (Math.PI * 0.3 + (s.chute ? 210 * s.chute.open : 0) + (s.drogue || 0) * 8), T = (k.thrust || 0) + (k.boostF || 0), P = this.fr.pos; A.update({ p: P, forces: { weight: [-this.fr.up.x * g, -this.fr.up.y * g, -this.fr.up.z * g], thrust: [n.x * T, n.y * T, n.z * T], drag: [-a.x / d * D, -a.y / d * D, -a.z / d * D], lift: [0, 0, 0] } }, this.camera.position);
  }

  // ---------- The dashboard ----------
  dashboard(dt) {
    const f = this.f, k = f.k; if (!f.leg) return; const s = { ...(f.leg.show?.(f) || {}) }; s.gauges = gaugesOf(f, s); s.points = f.leg.points?.(f); s.chips = this.end ? null : f.leg.chips?.(f); const g = f.goal, warp = g ? `⏩ Fast-forward ×${Math.round(f.speedNow || 1)}` : f.speedUp > 1 ? `⏩ Time ×${Math.round(f.speedUp)}` : '';
    this.dash.update(f, { note: this.end && !f.telling ? '' : f.note, who: f.who, warn: k.q > k.s.qMax * 0.97 && k.s.on, inst: readings(f, s), show: s, action: this.end ? null : f.action, extra: this.end ? null : f.leg.extra?.(f), warp, forces: this.forces, touch: this.coarse }, dt); this.tagsNow();
  }
  // Little labels on things in the picture.
  tagsNow() {
    const list = [], f = this.f, k0 = f.k, put = (id, p, text, lift = 0, minor = false, edge = false) => { V.copy(p).addScaledVector(this.fr.up, lift); bendPoint(V, this.camera); V.project(this.camera); if (edge && V.z < 1) { V.x = clamp(V.x, -0.94, 0.94); V.y = clamp(V.y, -0.8, 0.74); } if (V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1) return; list.push({ id, x: (V.x + 1) / 2 * innerWidth, y: (1 - V.y) / 2 * innerHeight, text, minor }); };
    for (const [d, o] of this.view.debris) if (d.t > 0.25 && (d.t < 4 || d.kind === 'payload' && f.m.voices !== undefined) && !d.stop) { if (d.kind === 'stage') put('stage', o.g.position, d.ids.some(p => p.id === 'service') ? 'The engine: job done' : 'Empty stage: only weight', 4); if (d.kind === 'payload') put('sat', o.g.position, f.def.id === 'm8' ? f.m.voices ? `Heard so far: ${f.m.voices} ships and planes` : 'The Lantern' : f.m.voices !== undefined ? `Maya hears ${f.m.voices} voices` : 'The glass lantern', 2); if (d.kind === 'fairing_a') put('fa', o.g.position, 'Shells: job done', 3); } for (const t of f.leg.tags?.(f, this) || []) put(t.id, t.p, t.text, t.lift || 0, t.minor, t.edge); if (this.set?.cross?.visible && f.k.agl > 60) put('cloth', this.set.cloth.position, 'Ingrid’s blanket', 9); if (f.twin && !f.twin.s.landed && this.set?.tf) put('twin', this.set.tf.pos, f.m.gap > 60 ? `Ingrid · ${m0(f.m.gap)} m below` : 'Ingrid', 6, false, true); const B = f.def.up?.band; if (B && k0.alt > 40 && k0.alt < B.from - 45 && k0.vUp > 0) put('wind', vec(f.place(-30, -170, B.from + 25)), 'Crosswind', 0, false, true); this.dash.setTags(this.end ? [] : list);
  }

  // ---------- What happens ----------
  event(type, d) {
    const S = this.sound, f = this.f, D = this.dash; if (!f && type !== 'x') return; const k = f.k, fr = this.fr, burst = (...a) => this.view.burst(...a);
    switch (type) {
      case 'tell': narrator.say(d, 0.35, { phone: true }); break; case 'hush': narrator.stop(); break; case 'call': phone.call(d, { air: true }); break;
      case 'count': D.tick(d); S.play('beep', 0.5, d ? 1 : 1.5) || S.blip(d ? 660 : 990, d ? 660 : 990, 0.16, 'square', 0.12); if (d === 3) this.pad.want = 1; break;
      case 'ignite': { const solid = PARTS[d]?.engine.kind === 'solid'; if (PARTS[d]?.engine.kind !== 'ion') S.play(solid ? 'fuse' : 'ignition', 0.75); if (!k.s.clamp && f.m.lift) this.jolt = 0.4; break; }
      case 'liftoff': this.fcam.stay(1.5, 2.6); D.shout('Lift-off!', 'good'); this.jolt = 0.6; break;
      case 'glide': case 'whisper': this.moment(type); break;
      case 'gust': S.play('whoomph', 0.4, 0.8); this.jolt = 0.45; break;
      case 'lump': { const h = clamp(Math.abs(d) / 12, 0, 1); S.play('touchdown', 0.25 + 0.4 * h, 0.8); S.play('whoomph', 0.15 + 0.25 * h, 1.3); this.jolt = 0.3 + 0.6 * h; this.frame3(f); burst(fr.pos.clone().addScaledVector(V.copy(fr.air).normalize(), 1.5).addScaledVector(fr.up, -Math.sign(d) * 1.15), fr.up, 5 + Math.round(6 * h), '#ffe2bd', 0.2, 4, 0.6, fr.air.clone().normalize().multiplyScalar(-11)); break; }   // what is left of it is swept back past the ship
      case 'burnout': if (k.s.stages || !f.leg?.quiet) D.shout(PARTS[k.engine?.id]?.engine.kind === 'solid' ? 'Burnt out' : 'Tank empty', 'blue'); this.later(() => { if (this.f === f && !this.f.over) this.moment('burnout'); }, 1.1); break;
      case 'stage': S.play('decouple', 0.8) || S.play('pop', 0.8); this.jolt = 0.7; this.frame3(f); burst(fr.pos.clone().addScaledVector(fr.nose, -k.W.cm), fr.up, 12, '#fff4dc', 0.9, 7, 1.1); D.shout(`Stage ${k.s.stages} away!`); this.look(f.def.up?.band ? { az: 22, el: innerHeight > innerWidth ? -22 : -9, d: 44, up: 1 } : { az: 38, el: 26, d: 30, up: -3 }, f.def.up?.band ? 1.4 : 2.1); break;   // Mission 7: the wind above is in the picture already
      case 'shed': S.play('decouple', 0.8); this.jolt = 0.6; this.frame3(f); burst(fr.pos.clone().addScaledVector(fr.nose, -k.W.cm), fr.up, 8, '#fff4dc', 0.7, 5, 1); D.shout(d === 'capsule' ? 'Engine away!' : 'Stage away!'); this.look({ az: 52, el: 18, d: 20, up: 0 }, 2.4); break;
      case 'boosters': S.play('decouple', 0.7); this.jolt = 0.5; D.shout('Boosters away!'); this.look({ az: 24, el: 20, d: 38, up: -3 }, 1.8); break;
      case 'fairing': S.play('decouple', 0.8); S.play('servo', 0.4); D.shout('Shells open!'); this.look({ az: 52, el: 14, d: 25, up: 1 }, 2.4); break;
      case 'payload': S.play('servo', 0.7); S.play('pop', 0.5); this.look({ az: 52, el: 9, d: 10.5, up: 0.2, ahead: 0, mix: 1, fov: 42 }, f.def.chart === 'orbit' && !this.free ? 60 : 7); break;
      case 'silence': S.hiss?.(1.6, 0.16); break; case 'voices': S.hiss?.(0.7, 0.1); break;
      case 'voice': S.play('tick', 0.35, 0.7 + d * 0.05); break; case 'smash': S.play('egg', 0.8) || S.play('crash', 0.35, 1.8); D.flash(); break;
      case 'drogue': S.play('chute', 0.35, 1.3); break; case 'chute': S.play('chute', 0.8); this.jolt = 0.8; break; case 'torn': S.play('puff', 0.8, 0.8); D.shout('Riiip!'); break;
      case 'touch': if (k.s.body !== 'moon') { S.play(d.wet ? 'splash' : 'touchdown', 0.8); this.frame3(f); if (d.wet) this.moments.splash(fr.pos.clone().setLength(R + WATER), V.set(0, 0, 0), 0.9); else burst(fr.pos.clone().addScaledVector(fr.up, -k.W.cm), fr.up, d.wet ? 22 : 12, d.wet ? '#eaf7ff' : '#d8c7a0', d.wet ? 1.3 : 1.1, d.wet ? 9 : 5, 1.3); } break;
      case 'dead': S.play('crash', 0.9) || S.crunch(); this.jolt = 1.6; this.frame3(f); this.view.explode(k, fr); D.flash(); break;
      case 'zap': S.play('backfire', 0.9) || S.crunch(); D.flash(); this.jolt = 1; this.storm.zap(d); d.hitT = D.chart.t; D.chart.flash = 1; break;
      case 'body': this.frame3(f); this.fcam.cut(this.shot()); this.shotT = 0; this.later(() => { if (this.f === f && !f.over && d === 'moon') this.moment('moon'); }, 1.6); break;
      case 'jets': this.view.jet(2.2); for (let i = 0; i < 4; i++) this.later(() => { if (this.f === f) S.play('puff', 0.26, 1.3 + Math.random() * 0.3); }, i * 0.5); break;
      case 'cheer': S.play('checkpoint', 0.55); D.shout(d, 'good'); break; case 'fuel': S.play('servo', 0.5, 0.8); D.shout('Tank full!', 'blue'); break; case 'puff': this.view.jet(0.42); S.play('puff', 0.2, 1.25 + Math.random() * 0.35); break;
      case 'checkpoint': { S.play('checkpoint', 0.55); D.shout('Checkpoint saved', 'blue'); if (d === 'the way down' && !this.free) this.progress.set('atMoon', { v: 1, id: this.id, s: f.saved }); const p = { space: 'top', 'the fire': 'air', orbit: 'parked', 'the last 200 metres': 'final' }[d]; if (p) this.later(() => { if (this.f === f && !f.over) this.moment(p); }, p === 'final' ? 0.7 : 1.3); break; } case 'warp': S.play('tick', 0.5); break; case 'refuse': S.play('miss', 0.35); break; case 'act': case 'point': S.play('click', 0.45); break;
      case 'fail': this.fail(d); break; case 'done': this.done(d); break; case 'retry': this.view.reset(); this.end = null; this.landAz = null; D.chart.reset(); this.frame3(f); this.shotT = 0; this.fcam.cut(this.shot()); break;
    }
    const pic = PICTURE[this.id]; if (pic?.[0] === type) this.photo(pic[1]); this.set?.event?.(type, d); f.leg?.seen?.(f, type, d, this);
  }
  // One picture of every mission goes into the album.
  photo(wait) { if (!this.free && !album.shot) album.ask(this.id, wait, () => { V.copy(this.fr.pos).project(this.camera); return [(V.x + 1) / 2, (1 - V.y) / 2]; }); }
  fail(x) {
    if (this.end) return; this.end = 'showing'; const f = this.f; if (!f.k.s.dead && x.stamp === 'SPLAT') { this.sound.play('crash', 0.8) || this.sound.crunch(); this.view.explode(f.k, this.fr); this.jolt = 1.3; } this.later(() => { if (this.f !== f) return; this.sound.quiet(); this.end = 'card'; const was = f.saved && JSON.parse(f.saved).m, safe = was && !was.leg ? was.safe : null, cp = f.m.leg > 0 || was?.leg > 0 || safe; const o = { step: this.step, title: this.free ? `Free flight · ${this.def.title}` : this.def.title, who: f.who, label: safe || undefined, ...x, onRetry: cp ? () => { this.cards.close(); f.retry(); } : null, onRestart: () => { this.cards.close(); this.fly(f.ids); }, onMap: () => this.leave(), onWorkshop: this.def.vehicle ? null : () => { this.cards.close(); this.workshop({ stamp: x.stamp, why: x.why }); } }; this.cards.fail(o); }, Math.max(1.2, x.after + 0.7));
  }
  done(r) {
    if (this.end) return; this.end = 'showing'; const f = this.f, had = { ...this.progress.stamps(this.id) }; if (!this.free) { this.progress.award(this.id, r, r.best, r.rule); this.keep(f); } this.sound.play('win', 0.8); this.dash.shout(r.shout || 'Mission done!', 'good');
    if (this.free) return void this.later(() => { if (this.f === f) this.log(r, f); }, r.wait ?? 2.8);
    this.later(async () => { if (this.f !== f) return; this.end = 'card'; this.sound.quiet(); for (const p of [r.papers || []].flat()) if (!book.has(p.id || p)) { await book.stamp(p.id || p, { tell: p.tell }); if (this.f !== f) return; } const nx = this.id === 'm13' ? EVENING : nextOf(this.id), o = { step: this.step, got: r, had, stats: r.stats || [], next: nx, pics: f.pics || album.of(this.id), onNext: () => this.onExit(nx.id), onAgain: () => { this.cards.close(); this.fly(f.ids); }, onMap: () => this.onExit('map'), onWorkshop: this.def.vehicle ? null : () => { this.cards.close(); this.workshop(); } }; this.cards.result(o); }, r.wait ?? 2.8);
  }
  // The end of a free flight: no stamps, but the numbers of this flight beside your records.
  log(r, f) {
    this.end = 'card'; this.sound.quiet(); const stats = (r.stats || []).map(([label, text, key, v, fmt, low]) => { if (!key || !Number.isFinite(v)) return { label, text }; const old = this.progress.record(this.id, key, v, !!low); return { label, text, best: old === undefined ? '' : fmt(old), beaten: old !== undefined && fmt(old) !== text && (low ? v < old : v > old) }; });
    this.cards.free({ title: this.def.title, word: r.shout, line: r.line, art: bookOf(this.id, f.ids) === 'm8' && f.m.top < 1000 * AIR ? 'm5' : bookOf(this.id, f.ids), stats, pics: f.pics || [], onAgain: () => { this.cards.close(); this.fly(f.ids); }, onWorkshop: this.def.vehicle ? null : () => { this.cards.close(); this.workshop(); }, onMap: () => this.leave() });
  }
  // The photographs go into the passport, small.
  keep(f) { if (!f.pics?.length) return; const all = { ...this.progress.get('photos', {}) }; for (const p of f.pics) { const c = document.createElement('canvas'); c.width = c.height = 150; c.getContext('2d').drawImage(p.canvas, 0, 0, 150, 150); all[p.id] = { name: p.name, src: c.toDataURL('image/jpeg', 0.72) }; } this.progress.set('photos', all); }
}
