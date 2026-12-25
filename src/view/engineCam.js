// The engine at work, in a small window of the flight picture (key I): the cut-open engines of the garage's lessons, driven by what the
// plane's own engine does this moment: how fast it turns, how much air it finds, its petrol, its sparks, its fire. In thin air you see
// fewer grains of air in every gulp, and dark smoke, because there is too much petrol for them.
//   const e = new EngineCam({ renderer, looks }); e.toggle(); each frame e.frame(plane, dt) and, when the world is drawn, e.draw()
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { plainMaterial } from './chunks.js';
import { Overlay } from '../garage/air.js';
import { t as tongue } from '../story/lang.js';

const $ = id => document.getElementById(id), D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const LAMP = new THREE.Vector3(-0.42, 0.66, 0.62).normalize();   // where the light comes from in the window: over your left shoulder
const AWAY = 20000;   // the engine floats far out in space, so that no cloud, no haze and no bend of the little Earth gets to it (m)
const BEST = 332;     // degrees of the crank at which the spark comes
const STROKES = ['Suck', 'Squeeze', 'Bang', 'Blow'];
const VIEW = { racer: { at: [-0.02, 3.16, 0], h: 2.35, az: -9, el: 5, fov: 30, back: '#26343f' }, jet: { at: [0.26, 0, 0], h: 2.42, az: -8, el: 6, fov: 24, back: '#26343f' } };

export class EngineCam {
  constructor({ renderer, looks }) {
    Object.assign(this, { renderer, looks }); this.card = $('engwin'); this.hole = $('enghole'); this.text = $('engtext'); this.words = $('engwords'); this.kind = null; this.rigs = {}; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1.3, 0.5, 60);
    this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.scene.add(this.root); this.key = new THREE.DirectionalLight('#fff6e6', 2.6); this.scene.add(this.key, this.key.target, new THREE.HemisphereLight('#dfe9ff', '#7d7f92', 1.5)); this.q = new THREE.Quaternion(); this.m = new THREE.Matrix4(); this.one = new THREE.Vector3(1, 1, 1); this.p = new THREE.Vector3(); this.a = new THREE.Vector3();
    this.air = { vac: 1, reach: 1, hub: new THREE.Vector3(), key: new THREE.Vector3(1.10, 1.03, 0.92), shade: new THREE.Vector3(0.44, 0.46, 0.60), low: new THREE.Vector3(0.20, 0.17, 0.16) }; this.size = new THREE.Vector2(); this.ms = 2; this.pace = 1; this.said = '';
  }
  get on() { return !this.card.hidden; }
  // Loads an engine the first time it is looked at. Its parts must not mind where on Earth they are: plain materials.
  rig(kind) {
    return this.rigs[kind] ||= (async () => {
      const name = kind === 'jet' ? 'engine_jet' : 'engine_radial', g = await new GLTFLoader().loadAsync(`assets/models/${name}.glb`), root = g.scene, nodes = {}, plain = new Map(); root.traverse(o => { if (o.name) nodes[o.name] = o; if (!o.isMesh) return; const m = o.material; if (!plain.has(m)) { plainMaterial(m); if (m.transparent) m.depthWrite = false; plain.set(m, m); } o.frustumCulled = false; }); root.updateMatrixWorld(true);
      const set = new THREE.Group(); set.visible = false; this.root.add(set); const fx = new Overlay(this.renderer, this.looks, this.scene, this.root.matrix, { own: true }); fx.root.matrixAutoUpdate = false; const model = { root, nodes }, r = { set, fx, kind };
      if (kind === 'jet') { const { JetRig } = await import('../garage/jetRig.js'), J = r.jet = new JetRig({ models: { engine_jet: model }, fx, add: o => set.add(o), loop() {} }); for (const c of J.g.children) if (c !== root) c.visible = false; nodes.shell_front.visible = nodes.starter.visible = false; J.at.set(0, 0, 0); J.hold = true; J.vol = 0; }
      else { const [{ EngineRig, GasView }, { Cylinder, strokeAt }] = await Promise.all([import('../garage/engineRig.js'), import('../sim/cylinder.js')]); set.add(root); r.E = new EngineRig(model, new THREE.Vector3(), 1); r.C = new Cylinder({ h: 0.0625, gap: 0.052, max: 2600 }); r.gas = new GasView(fx, r.E, r.C); r.strokeAt = strokeAt; r.spin = 0; }
      return r;
    })().catch(e => { console.error('engine window', e); return null; });
  }
  toggle(on = this.card.hidden) { this.card.hidden = !on; $('bEngine').setAttribute('aria-pressed', on); if (!on) this.said = ''; }

  // What the plane's engine does, dt seconds on.
  frame(P, dt) {
    if (!this.on) return; const kind = P.kind === 'jet' ? 'jet' : 'racer'; if (this.kind !== kind) { this.kind = kind; this.now = null; this.card.dataset.kind = kind; this.card.querySelector('h3').textContent = tongue(kind === 'jet' ? 'The jet engine' : 'One of the seven pots'); this.words.innerHTML = (kind === 'jet' ? ['Squeeze', 'Burn', 'Turn', 'Push'] : STROKES).map(w => `<b>${tongue(w)}</b>`).join(''); this.rig(kind).then(r => { if (this.kind !== kind) return; this.now = r; for (const k in this.rigs) this.rigs[k].then(q => { if (q) q.set.visible = q === r; }); }); }
    const r = this.now; if (!r) return; const air = P.rho / 1.225; if (dt > 0) kind === 'jet' ? this.runJet(r, P, dt, air) : this.runPots(r, P, dt, air);
  }
  runPots(r, P, dt, air) {
    const { C, E, gas } = r, fuel = (P.fuel ?? 1) > 0 && !P.cut && !P.seized; C.air += (Math.max(0.05, air * (P.boosting ? 1.25 : 1)) - C.air) * Math.min(1, dt * 3); C.throttle = clamp(0.16 + 0.84 * P.throttle, 0.16, 1); C.mix = fuel ? (P.boosting ? 1.3 : 1.02) : 0;
    const rps = P.rpm < 40 ? 0 : (0.22 + 0.78 * P.rpm / 2750) * this.pace, w = rps * 360, n = clamp(Math.ceil(Math.max(dt / 0.0167, w * dt / 6)), 1, 3), t0 = performance.now();
    for (let i = 0; i < n; i++) { const a = C.deg, dd = w * dt / n; if (a < BEST && a + dd >= BEST && !(P.misfire > 0) && !P.seized && fuel) { C.spark(); gas.burst(0, 3.48, 12, { speed: 2.2, life: 0.18, r: 0.011, c: [0.85, 0.95, 1] }); } C.step(dt / n, dd); }
    this.ms += (performance.now() - t0 - this.ms) * 0.05; this.pace = clamp(this.pace + (this.ms > 6 ? -0.25 : this.ms < 4 ? 0.1 : 0) * dt, 0.45, 1);   // a slow machine turns it slower
    r.spin += w * dt * 2.2; E.set(C.deg, { throttle: C.throttle, spin: r.spin }); gas.sync(dt); const s = rps ? r.strokeAt(C.deg) : -1; if (s !== this.stroke) { this.stroke = s;[...this.words.children].forEach((e, i) => e.classList.toggle('on', i === s)); }
    this.say(`${Math.round(P.rpm / 10) * 10} turns a minute · air\u00a0${Math.round(air * 100)}%`);
  }
  runJet(r, P, dt, air) {
    const J = r.jet, e = J.e; e.n = P.n; e.lit = P.lit; e.air = P.n * air; e.gas = e.temp = P.egt || 15; e.thrust = P.push || 0; J.fuel = P.lit; J.update(dt, { density: air }); const s = P.lit ? 4 : P.n > 0.05 ? 1 : 0; if (s !== this.stroke) { this.stroke = s;[...this.words.children].forEach((w, i) => w.classList.toggle('on', i < s)); }
    this.say(P.lit ? `Shaft ${Math.round(P.n * 100)}% · gas ${Math.round((P.egt || 15) / 10) * 10}°C · air\u00a0${Math.round(air * 100)}%` : `The fire is out · air\u00a0${Math.round(air * 100)}%`);
  }
  say(t) { if (t !== this.said) { this.said = t; this.text.textContent = tongue(t); } }

  // Into the hole of its card. sun: where the world's light comes from; the window turns with it, so its lamp never moves.
  draw(sun) {
    const r = this.now; if (!this.on || !r) return; const b = this.hole.getBoundingClientRect(); if (b.width < 8 || !this.hole.offsetParent) return; const px = this.renderer.getDrawingBufferSize(this.size), k = px.x / innerWidth, at = { x: Math.round(b.left * k), y: Math.round(px.y - b.bottom * k), w: Math.round(b.width * k), h: Math.round(b.height * k) };
    this.q.setFromUnitVectors(LAMP, sun); this.p.copy(sun).multiplyScalar(AWAY); this.root.matrix.compose(this.p, this.q, this.one); this.root.updateMatrixWorld(true); r.fx.root.matrix.copy(this.root.matrix); r.fx.settle(at); this.key.position.copy(this.p).addScaledVector(sun, 30); this.key.target.position.copy(this.p); this.key.target.updateMatrixWorld();
    const v = VIEW[r.kind], c = this.cam, asp = at.w / at.h, d = v.h / 2 / Math.tan(v.fov * D / 2), az = v.az * D, el = v.el * D; c.fov = v.fov; c.aspect = asp; this.a.set(...v.at); c.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(this.a).applyMatrix4(this.root.matrix); c.up.set(0, 1, 0).applyQuaternion(this.q); c.lookAt(this.a.applyMatrix4(this.root.matrix)); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.looks.overlay(this.scene, c, this.air, at, v.back, [r.fx]);
  }
}
