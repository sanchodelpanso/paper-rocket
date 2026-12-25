// The race of the ion lesson: two pucks and a row of lamp rings, a good kilometre over the evening Earth. The course is an orbit: flying on, the sun sinks behind
// you, the Earth's shadow comes, and the sun rises in front. Your puck stays at the origin of a frame of its own (x forward, y away from the Earth, z to the
// camera), the rings come toward it and the real Earth turns underneath. All numbers come from RaceSim in sim/ions.js.
import * as THREE from 'three';
import { el, drag } from '../ui/widgets.js';
import { t as tongue } from '../story/lang.js';
import { RaceSim, LANE } from '../sim/ions.js';
import { space, sunDir } from '../sim/celestial.js';
import { R as EARTH, dirOfGeo } from '../sim/planet.js';
import { Overlay, Grains } from './air.js';
import { Lamps, Confetti } from './fair.js';
import { Glow } from './ionView.js';
import { mesh, paint, lathe } from './things.js';

const PI = Math.PI, D = PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k, rnd = (a = 1, b = 0) => b + (a - b) * Math.random(), turnTo = d => ((d % 360) + 540) % 360 - 180;
const HOUR = 13.6, STEP = 14, SIDE = -2.3, MID = SIDE / 2, AXLE = 1.24, TUNE = [0, 2, 4, 7, 9];   // HOUR: the clock at home, it decides over which countries the race runs · STEP: metres between two rings · SIDE: where the other puck flies · AXLE: the panel's height

// Up here the sun shines from below the horizon, which the painted light does not expect: these things get their light from the race.
const LIGHT = { uRKey: { value: new THREE.Vector3(1, 1, 1) }, uRShade: { value: new THREE.Vector3(0.2, 0.22, 0.34) } };
function sunlit(m) {
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, LIGHT); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRKey, uRShade; void raceLight(float e, out vec3 key, out vec3 shade) { key = uRKey; shade = uRShade; }').replace('void main() {', 'void main() {\n#define dayLight raceLight\n'); };
  m.customProgramCacheKey = () => 'ion-race'; return m;
}
const DARK = new THREE.Color('#1d3f9c'), BRIGHT = new THREE.Color('#58b4ff'), HOLE = new THREE.Color('#2e2048'), HOT = new THREE.Color('#d9b4ff');
const P = (c, o) => sunlit(paint(c, o)), at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

export class Race {
  constructor(L, { phone = false } = {}) { Object.assign(this, { L, phone, on: false, R: new RaceSim(), tries: 0, clean: false, ace: false, run: false, done: false, t: 0, rung: 0, it: 0, M: new THREE.Matrix4(), Mi: new THREE.Matrix4(), eye: new THREE.Vector3(), X: new THREE.Vector3(), Y: new THREE.Vector3(), Z: new THREE.Vector3(), W: new THREE.Vector3(), sun: new THREE.Vector3(), north: new THREE.Vector3(...dirOfGeo(89.999, 0)) }); }

  // ---------- Building ----------
  build() {
    const { L } = this; this.track = new THREE.Group(); this.track.matrixAutoUpdate = false; L.set.add(this.track); this.me = ionPuck(); this.other = rocketPuck(); this.track.add(this.me.g, this.other.g);
    const ring = Array.from({ length: 30 }, (_, i) => new THREE.Vector3(0, 0.45 + Math.cos(i / 30 * PI * 2) * 2.75, Math.sin(i / 30 * PI * 2) * 2.75)); this.rings = Array.from({ length: this.phone ? 8 : 10 }, () => { const l = new Lamps(ring, { every: 0.62, wire: 0.045, bulb: 0.10 }); sunlit(l.wire); sunlit(l.mat); l.g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = false; }); this.track.add(l.g); return l; }); this.goal = finish(); this.track.add(this.goal);
    const fx = this.fx = new Overlay(L.G.renderer, L.G.looks, L.G.scene, this.M); this.glow = new Glow(fx, 420); this.fire = fx.add(new Grains(fx, { max: 420, add: true, stretch: 0, px: 1, order: 3, soft: 1, shine: 0 })); this.dust = fx.add(new Grains(fx, { max: 500, stretch: 0.03, px: 1.0, order: 4, soft: 0.4 })); this.lit = fx.add(new Grains(fx, { max: 1500, add: true, stretch: 0.028, px: 1.0, order: 5, soft: 0.8, shine: 0.6 })); this.conf = new Confetti(fx, 320);
    this.rays = Array.from({ length: this.phone ? 90 : 130 }, () => ({ a: rnd(1.6, -1.6), b: rnd(2, -2), s: rnd(5, -4) })); this.specks = Array.from({ length: 70 }, () => ({ x: rnd(26, -10), y: rnd(5, -3.5), z: rnd(3.5, -9) })); this.beam = []; this.flame = []; this.bits = []; this.spark = [];
    this.dial = this.dialUi(); this.engine = L.button('right', { label: 'Engine', key: 'Space', kind: 'gold big ion-go', hold: true, onDown: () => { this.hold = true; }, onUp: () => { this.hold = false; } }); this.tank = L.bar('right', { label: 'Xenon', min: 0, max: 100, fmt: () => '', col: '#a884ff', bands: [{ from: 0, to: 25, col: '#e9c75a' }] }); this.tank.el?.classList.add('ion-tank'); L.show([this.engine, this.tank, this.dial], false); css();
  }
  // The dial: the puck from the side. The sun runs round its rim, the Earth hides it at the bottom, and the panel's gaze is yours to turn.
  dialUi() {
    const { L, R } = this, dip = R.dip, A = (d, r) => `${(Math.cos(d * D) * r).toFixed(2)} ${(-Math.sin(d * D) * r).toFixed(2)}`, arc = (a, b, r) => `M${A(a, r)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 0 ${A(b, r)}`;
    const e = el(`<div class="w ion-dial" role="slider" tabindex="0" aria-label="Panel"><svg viewBox="-60 -60 120 120"><defs><clipPath id="iondisc"><circle r="54"/></clipPath><radialGradient id="ionearth" cy=".2"><stop offset="0" stop-color="#4d9bd8"/><stop offset="1" stop-color="#1c4f94"/></radialGradient></defs>
      <circle r="57" fill="#141e2c" fill-opacity=".8"/><g clip-path="url(#iondisc)"><circle cy="70" r="${(70 * Math.cos(dip * D)).toFixed(1)}" fill="url(#ionearth)"/><path d="M-26 34q8-7 15-3t12 0q4 7-3 9t-14 2zM10 26q9 0 14 6t-3 10q-9 0-11-7z" fill="#6fb35c"/></g>
      <path d="${arc(-dip, 180 + dip, 49)}" fill="none" stroke="#ffd35c" stroke-opacity=".55" stroke-width="6" stroke-linecap="round"/><path d="${arc(180 + dip + 7, 360 - dip - 7, 49)}" fill="none" stroke="#0a1220" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 9"/>
      <g class="gaze"><path d="M0 0L42 -13A44 44 0 0 1 42 13Z" class="cone"/><rect x="-3.5" y="-23" width="7" height="46" rx="3" class="plate"/><path d="M3.500 -19V19" stroke="#7fb4ff" stroke-width="3"/></g><circle r="5" fill="#f3e7d0"/>
      <g class="sun"><circle r="9.500" fill="#ffd35c"/><circle r="9.500" fill="none" stroke="#fff3c4" stroke-width="2"/></g></svg><span class="ion-keys"><kbd>←</kbd><kbd>→</kbd></span></div>`, L.left);
    const svg = e.querySelector('svg'); drag(e, (ev, k) => { e.classList.toggle('held', k !== 'up'); if (k === 'up') return; const r = svg.getBoundingClientRect(), x = ev.clientX - (r.left + r.width / 2), y = ev.clientY - (r.top + r.height / 2); if (Math.hypot(x, y) > 9) R.want = Math.atan2(-y, x) / D; });
    e.gaze = e.querySelector('.gaze'); e.sun = e.querySelector('.sun'); e.cone = e.querySelector('.cone'); return e;
  }
  way() { const s = this.L.scoreEl; s.hidden = false; s.innerHTML = '<div class="ion-way"><i class="it"></i><i class="me"></i></div><em class="ion-gap"></em>'; this.wayEl = { it: s.querySelector('.it'), me: s.querySelector('.me'), gap: s.querySelector('.ion-gap') }; this.wayEl.gap.hidden = true; }   // the line on top: how far both have come

  // ---------- In and out ----------
  enter() { const { L } = this, G = L.G; if (!this.track) this.build(); this.on = true; L.cloth(false, 0.01); this.rigM = L.rig.M; L.rig.M = this.M; this.lim = L.rig.limit; L.rig.limit = [30, 8, 26]; G.hour(HOUR, 0); G.box = 6; this.reset(); this.space(true); this.place(); this.look('start', 0); }
  // The painted sky turns into space with the height of the camera. The race flies lower than that, to have more of the Earth in the picture, so the sky (and only the sky) is told a greater height.
  space(on) { const d = this.L.G.looks.anime?.dome; if (d) d.up = on ? 2500 : 0; }
  leave() { const { L } = this; this.space(false); if (this.rigM) { L.rig.M = this.rigM; L.rig.limit = this.lim; this.rigM = null; } }
  reset() { const { L, R } = this; R.reset(Math.min(0.12, this.tries * 0.05)); this.hold = false; this.engine.release(); this.said = {}; this.rung = 0; this.shown = ''; this.beam.length = this.flame.length = this.bits.length = 0; this.spin = this.it = this.noLight = this.idle = this.missed = 0; if (this.tries) for (const k of ['clean', 'ace']) if (!L.got[k]) L.regain(k); R.panel = R.want = 40; }
  view(id) {
    // Each for a wide screen, for an upright phone and for a phone on its side.
    const V = { start: [{ at: [0.4, 0.22, MID], w: 5.8, h: 3.7, az: -52, el: 19, fov: 48 }, { at: [0.2, 0.3, MID], w: 4.5, h: 4.9, az: -64, el: 20, fov: 54 }, { at: [0.4, 0.2, MID], w: 5, h: 3.1, az: -52, el: 19, fov: 48 }],
      chase: [{ at: [0.7, 0.55, MID * 0.4], w: 7.4, h: 4.3, az: -58, el: 19, fov: 54 }, { at: [0.8, 0.7, MID * 0.7], w: 4.5, h: 6, az: -80, el: 21, fov: 60 }, { at: [0.9, 0.62, MID * 0.4], w: 5.4, h: 2.9, az: -60, el: 19, fov: 54 }],
      side: [{ at: [0.8, 0.4, MID], w: 8.0, h: 4.0, az: -44, el: 21, fov: 48 }, { at: [0.6, 0.5, MID * 0.9], w: 5.0, h: 5.6, az: -84, el: 20, fov: 58 }, { at: [1.0, 0.5, MID], w: 6.4, h: 3.0, az: -46, el: 20, fov: 50 }],
      win: [{ at: [-1.4, 0.1, MID * 0.55], w: 6.8, h: 4.3, az: 60, el: 13, fov: 50 }, { at: [-1.0, 0.45, MID * 0.4], w: 4.0, h: 5.6, az: 74, el: 15, fov: 56 }, { at: [-1.4, 0.0, MID * 0.5], w: 6.6, h: 4.2, az: 60, el: 13, fov: 50 }] }; return V[id][this.shape];
  }
  get shape() { return innerWidth < innerHeight ? 1 : innerHeight < 500 ? 2 : 0; }
  look(id, sec = 2.4) { if (this.shown === id && this.seen === this.shape) return; this.shown = id; this.seen = this.shape; this.L.rig.go(this.view(id), sec); }

  // ---------- The script ----------
  steps() {
    const { L } = this, me = this, r = this.R, say = (k, t, f) => { if (me.said[k]) return false; me.said[k] = true; if (f) L.shout(...f); L.say(t); return true; };
    return [
      { id: 'space', enter: async () => { L.okB.hidden = true; L.say(''); L.play('plasma', 0.4, 0.7); await me.wipe(0); if (L.dead) return; me.enter(); L.say('High above the Earth! The <u>red puck</u> has a rocket, <b>yours</b> has the whisper. First through the last ring wins.'); await me.wipe(1); if (L.dead) return; L.tag('it', 'Rocket', () => me.at(0, 1.1, SIDE), { side: 't', col: '#ff9d84' }).fit = true; L.tag('me', 'You', () => me.at(0, 1.8, 0), { side: 't', col: '#d3c0ff' }).fit = true; L.okB.hidden = false; }, ok: 'Let me steer!', leave: () => { L.untag('it', 'me'); L.show(me.dial, true); } },
      { id: 'panel', enter: () => { me.held = 0; }, say: 'Yours runs on <b>sunlight</b>. Turn the panel until the light falls straight on it: drag the dial to the sun.', update: dt => { me.held = r.off < 14 ? me.held + dt : 0; }, until: () => me.held > 0.8, hint: 'Drag round the dial, or press <b>←</b> and <b>→</b>, until the cone meets the sun.', after: 10, leave: () => { L.shout('Bright!', 'good', 1); L.play('checkpoint', 0.5); } },
      { id: 'whisper', enter: () => { L.show([me.engine, me.tank], true); me.pushed = 0; me.try = true; }, say: 'And now <b>hold</b> the engine button. It sips xenon, so let go whenever it’s no use.', update: dt => { if (me.hold) me.pushed += dt; }, until: () => me.pushed > 1 && (!me.hold || me.pushed > 2.4), hint: 'Hold the yellow button, or the space bar.', after: 9, leave: () => { me.try = false; } },
      { id: 'count', enter: () => { const x = r.x; me.n = 0; me.way(); r.v = 0; r.want = r.panel = r.sun; me.look('start', 1); if (x) L.tween(0.9, k => { r.x = x * (1 - k) ** 2; }); }, say: () => me.tries ? 'Once more, with a little less fuel for the rocket. And <b>let go</b> in the dark!' : 'A real race like this takes a month. We’ll watch it in <b>one minute</b>. Ready?', update: () => { const n = Math.floor((L.st - (me.tries ? 0.6 : 1.8)) / 0.8); if (n >= me.n && n < 4) { me.n = n + 1; if (n < 3) { L.shout(`${3 - n}`, '', 0.7); L.play('beep', 0.5, 1); } else L.play('beep', 0.6, 1.6); } }, until: () => me.n >= 4, leave: () => { me.run = true; me.bang(); } },
      { id: 'race', update: dt => { if (r.t > 1.9) say('gone', 'All its fuel in <b>one bang</b>! Now it can only coast. You keep pushing, and pushing.'); if (r.t > 9 && !r.even) say('slow', 'Keep the panel on the sun. Nothing slows you down up here, so <b>every little push stays</b>.'); if (r.even && r.t > 6) say('even', 'Now you’re <b>as fast as it is</b>. And you’re still pushing!', ['Same speed!', 'good', 1.4]); if (r.dusk - r.sun < 15) say('dusk', 'The sun goes down! In the Earth’s shadow there’s no current. Get ready to <b>let go</b>.'); me.nag(dt); }, until: () => r.over ? me.end() : r.phase > 0 },
      { id: 'dark', enter: () => { L.play('puff', 0.3, 0.6); L.say('Dark. <b>Let go</b>: you coast for free. Turn the panel to where the sun will <b>come up</b>, in front.'); }, update: dt => { me.nag(dt); if (me.hold && L.st > 1.6 && r.xe > 0) say('waste', 'No light, no push: the xenon just dribbles out. <b>Let go!</b>'); }, until: () => r.over ? me.end() : r.phase > 1 },
      { id: 'dawn', enter: () => { L.shout('Sunrise!', 'good', 1.3); L.play('checkpoint', 0.6, 0.9); L.say('<b>Engine on!</b> Follow the sun, and catch that rocket!'); }, update: dt => { if (r.passed && r.t - r.passed > 0.15 && say('past', r.xe > 0.27 ? 'You’re faster now, so you stay ahead. A <b>quarter of the xenon</b> saved is an Ace!' : 'You’re faster now, so it can’t catch you. Off to the <b>last ring</b>!', ['Past it!', 'done', 1.6])) { L.play('win', 0.35); L.rig.shake = 0.3; } if (!r.passed && r.len - r.xr < 90 && r.gap > 0) say('hurry', 'The last ring is coming. <b>Hurry!</b>'); if (r.xe <= 0) say('empty', 'The xenon is gone. Now you coast as well. <b>Fingers crossed!</b>'); me.nag(dt); }, until: () => r.over ? me.end() : false },
      { id: 'lost', enter: async () => { me.run = false; me.tries++; const g = Math.max(1, Math.round(r.gap)); L.play('miss', 0.6); L.shout(g < 40 ? 'So close!' : 'It won!', 'bad', 1.8); L.say(`${g < 40 ? `Only ${g} metre${g > 1 ? 's' : ''}!` : 'It won, half asleep.'} ${me.why()}`); await L.wait(3.4); if (L.dead) return; await me.wipe(0, 0.35); if (L.dead) return; me.reset(); me.look('start', 0); await me.wipe(1, 0.4); me.again = true; }, until: () => { if (!me.again) return false; me.again = false; return 'count'; } },
      { id: 'won', enter: () => { me.clean = r.clean; me.ace = r.xe >= 0.25; me.run = false; me.done = true; L.timeScale = 0.5; me.look('win', 2.6); me.cheer(); L.play('win', 0.6); L.show([me.dial, me.engine, me.tank], false); L.score(null); L.say(''); }, until: () => L.st > 2.4, leave: () => { L.timeScale = 1; } },
    ];
  }
  end() { this.L.untag('gap', 'nag'); this.nagged = ''; return this.R.over === 'won' ? 'won' : 'lost'; }
  why() { const R = this.R, bad = [[this.noLight, 'You kept the engine on in the dark: the xenon was wasted.'], [this.missed, 'Your panel looked away from the sun too often.'], [this.idle, 'The engine rested while the sun was shining.']].sort((a, b) => b[0] - a[0])[0]; return bad[0] > 2 ? bad[1] : R.xe <= 0 ? 'The xenon ran out too soon.' : 'Follow the sun a bit more closely.'; }   // what cost the most
  // A word on the puck when it could do better.
  nag(dt) {
    const { L, R, hold } = this, lit = R.light > 0.9 && R.t > 1.5; this.rest = lit && !hold ? (this.rest || 0) + dt : 0; const say = lit ? (R.off > (this.nagged ? 22 : 32) ? 'Turn me to the sun!' : this.rest > 1.4 && R.xe > 0.3 && !R.passed ? 'Engine on!' : '') : R.phase === 1 && hold && R.xe > 0 && L.st > 1.8 ? 'Let go!' : '';
    if (say === (this.nagged || '')) return; this.nagged = say; L.untag('nag'); if (say) L.tag('nag', say, () => this.at(0, AXLE + 0.55, 0), { side: 't', col: '#ffb27a' }).fit = true;
  }
  bang() { const { L } = this; L.shout('BANG!', 'bad', 1.1); L.rig.shake = 1; L.play('ignition', 0.6, 1.2); L.play('whoomph', 0.7, 0.8); L.say(''); this.flash = 1; this.look('chase', 3.2); L.tag('gap', '', () => this.at(Math.max(0, this.R.gap), 1.15, SIDE), { side: 't', col: '#ff9d84' }).fit = true; }
  cheer() { for (const [x, z] of [[0.4, 0.8], [-0.5, -0.9], [0.8, -2.4]]) this.conf.burst({ x, y: 0.3, z }, 80, { up: 5.5, wide: 3.4, size: 0.055, floor: -60 }); }
  // A round shutter that closes (0) and opens (1).
  wipe(open, sec = 0.6) { const e = this.shut ||= el('<div class="ion-wipe"></div>', document.body), f = k => { const r = (open ? k : 1 - k) ** 2 * 118; e.style.background = `radial-gradient(circle at 50% 44%, transparent ${r.toFixed(1)}%, #120a28 ${(r + 0.6).toFixed(1)}%)`; }; css(); return this.L.tween(sec, f).then(() => { if (open) { e.remove(); this.shut = null; } }); }

  // ---------- Every frame ----------
  at(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.track.matrix); }                 // a point of the race in the garage's frame (for labels)
  // Where on its orbit the race is: the place where the sun stands at the angle R.sun in the plane of the flight. The camera goes along.
  place() {
    const { X, Y, Z, W, M, L } = this, s = this.sun.fromArray(sunDir(space.t)), a = this.R.sun * D, h = EARTH + this.R.k.high; Z.copy(this.north).addScaledVector(s, -this.north.dot(s)).normalize().negate(); W.crossVectors(Z, s); Y.copy(s).multiplyScalar(Math.sin(a)).addScaledVector(W, Math.cos(a)); X.copy(s).multiplyScalar(Math.cos(a)).addScaledVector(W, -Math.sin(a));
    M.makeBasis(X, Y, Z).setPosition(Y.x * h, Y.y * h, Y.z * h); this.track.matrix.multiplyMatrices(L.G.inv, M); this.track.matrixWorldNeedsUpdate = true; this.fx.root.matrix.copy(M); L.G.focus.setFromMatrixPosition(M); L.rig.update(0);
  }
  update(dt, real) {
    const { R, L } = this, k = L.ks, turn = (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0) - (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0); this.t += dt; if (turn) R.want += turn * 105 * real; R.on = this.hold && (this.run || this.try) && R.xe > 0;
    if (this.run) { const p = R.phase; R.step(dt); if (R.light < 0.2 && R.on) this.noLight += dt; if (R.light > 0.8 && !R.on && R.xe > 0 && !R.passed) this.idle += dt; if (R.on && R.light > 0.8) this.missed += dt * (1 - Math.cos(R.off * D)) * 2; if (!R.clean) L.lose('clean'); if (R.xe < 0.25) L.lose('ace'); if (R.phase !== p && R.phase === 2) this.look('chase'); }
    else { if (this.try) { R.v += (R.on ? R.full : 0) * dt; R.x += R.v * dt; } const m = 200 * dt; R.panel += clamp(turnTo(R.want - R.panel), -m, m); R.off = Math.abs(turnTo(R.panel - R.sun)); R.power = R.light * Math.max(0, Math.cos(R.off * D)); if (this.done) { R.x += R.v * dt; R.xr += R.vr * dt; } }
    if (this.run) { const near = Math.abs(R.gap) < (this.shown === 'side' ? 24 : 15) && R.t > 8; this.look(near ? 'side' : 'chase', 2.8); }
    else if (this.shown) this.look(this.shown, 0.4);   // the screen was turned
    this.space(true); this.place(); this.show(dt, real);
  }
  show(dt) {
    const { R, L, me, other } = this, s = R.sun * D, push = R.on ? R.power : 0, V = R.v;
    // The sun's light on the pucks: gold, and red just before the Earth's edge swallows it.
    const g = soft(0, 26, Math.min(Math.abs(R.dusk - R.sun), Math.abs(R.sun - R.dawn))), l = R.light; LIGHT.uRKey.value.set(mix(0.15, mix(1.42, 1.26, g), l), mix(0.20, mix(0.62, 1.02, g), l), mix(0.38, mix(0.30, 0.76, g), l)); LIGHT.uRShade.value.set(mix(0.075, 0.24, l), mix(0.105, 0.25, l), mix(0.23, 0.42, l));
    // The pucks.
    this.p1 = (this.p1 || 0) + (push - (this.p1 || 0)) * Math.min(1, dt * 8); me.g.position.set(0, Math.sin(this.t * 1.1) * 0.03, 0); me.g.rotation.z = 0.02 * Math.sin(this.t * 0.8); me.panel.rotation.z = R.panel * D - PI / 2 - me.g.rotation.z; me.cell.color.copy(DARK).lerp(BRIGHT, R.power ** 3); me.cell.emissiveIntensity = 0.05 + 0.5 * R.power ** 3; me.grid.color.copy(HOLE).lerp(HOT, this.p1); me.grid.emissiveIntensity = 0.1 + 1.3 * this.p1; me.gas.opacity = 0.12 + 0.72 * R.xe; me.gas.color.setRGB(0.42 + 0.2 * (1 - R.xe), 0.24 + 0.4 * (1 - R.xe), 0.95);
    if (this.run) { this.it = Math.max(0, R.t - LANE.bang); this.spin += Math.min(1, this.it) * 0.35 * dt; } const blink = Math.sin(this.t * 5) > 0.2 ? 1 : 0; other.g.position.set(R.gap, Math.sin(this.t * 0.9 + 2) * 0.03, SIDE); other.g.rotation.x = Math.sin(this.spin) * 0.10; other.g.rotation.y = Math.sin(this.spin * 0.7) * 0.10; other.lamp.emissiveIntensity = 0.35 + 0.9 * blink; other.g.visible = R.gap < 240;
    // The rings: a few of them, handed on from behind to the front. Behind you they open wide, out of the picture. The last one stands in a chequered ring.
    const n0 = Math.max(1, Math.ceil((R.x - (this.done ? 60 : 9)) / STEP)), last = Math.round(R.len / STEP), K = this.rings.length, next = Math.floor(R.x / STEP) + 1; for (let i = 0; i < K; i++) { const n = n0 + i, q = this.rings[n % K], x = (n === last ? R.len : n * STEP) - R.x, far = soft(K * STEP - 4, K * STEP - 24, x + 9); q.g.visible = n <= last && far > 0.02 && (this.done || x > -6); q.g.position.set(x, 0, MID); q.g.scale.setScalar(far * (this.done || n === last ? 1 : 1 + 0.35 * Math.max(0, -x))); q.light(x < 0.3 ? 'hit' : n === next ? 'next' : 'off'); q.update(dt); }
    { const x = R.len - R.x, far = soft(K * STEP - 4, K * STEP - 24, x + 9); this.goal.visible = far > 0.02 && x > -60; this.goal.position.set(x, 0, MID); this.goal.scale.setScalar(Math.max(0.01, far)); }
    const rung = Math.floor(R.x / STEP); if (rung > this.rung) { this.rung = rung; if (this.run) { const i = rung % 15; L.chime(196 * 2 ** ((TUNE[i % 5] + 12 * Math.floor(i / 5)) / 12), 0.07 + 0.05 * Math.min(1, V / 20), 0.8); } }
    this.grains(dt, Math.cos(s), Math.sin(s), push, V, blink); this.ui();
    L.loop('ion', this.run || this.try ? 0.05 + 0.34 * push : 0, 0.8 + 0.5 * Math.min(1, V / 24), 0.12); L.loop('rocket', this.run && R.t < LANE.bang ? 0.55 : 0, 1, 0.1); L.loop('plasma', R.on && push < 0.3 ? 0.08 : 0, 0.5, 0.2);
  }
  grains(dt, C, S, push, V, blink) {
    const { R, lit, fire, dust, glow, L } = this; let n = 0, f = 0, d = 0; const eye = this.eye.setFromMatrixPosition(L.G.camera.matrixWorld).applyMatrix4(this.Mi.copy(this.M).invert()); glow.start(L.G.looks.name === 'anime'); this.flash = Math.max(0, (this.flash || 0) - dt * 1.6);
    // Sunlight, a golden rain: what falls on the panel ends there in a spark (as much of it as the panel is turned to the sun).
    const ph = R.panel * D, nx = Math.cos(ph), ny = Math.sin(ph), face = C * nx + S * ny, side = -S * nx + C * ny, px = -0.1;
    for (const r of this.rays) {
      const s0 = face > 0.02 ? -r.a * side / face : -99, u = r.a * (S * ny + C * nx) + s0 * (S * nx - C * ny), was = r.s; r.s -= 7.5 * dt; const hit = face > 0.02 && Math.abs(u) < 0.43 && Math.abs(r.b) < 0.86 && was >= s0 && r.s < s0; if (hit && R.light > 0.5) this.spark.push({ x: px - S * r.a + C * s0, y: AXLE + C * r.a + S * s0, z: r.b, t: 0 });
      if (hit || r.s < -4.5) { r.a = rnd(1.6, -1.6); r.b = rnd(2, -2); r.s = 5.5 + rnd(1.5); } const lx = px - S * r.a + C * r.s, ly = AXLE + C * r.a + S * r.s, a = R.light * 0.55 * soft(5.5, 3.5, r.s) * soft(-4.5, -2, r.s) * soft(3, 5, Math.hypot(lx - eye.x, ly - eye.y, r.b - eye.z)); if (a > 0.01 && n < lit.max) lit.set(n++, lx, ly, r.b, 0.011, -C * 7.5, -S * 7.5, 0, 1, 0.76, 0.32, a, 0.4);
    }
    for (const p of this.spark) { p.t += dt * 3.2; if (n < lit.max && p.t < 1) lit.set(n++, p.x, p.y, p.z, 0.05 * (0.5 + p.t), 0, 0, 0, 1, 0.85, 0.5, 0.75 * (1 - p.t), 1); } if (this.spark.length) this.spark = this.spark.filter(p => p.t < 1);
    // The whisper: violet where there is light, grey dribbling atoms where there is none.
    const mouth = () => { const r = 0.25 * Math.sqrt(Math.random()), w = rnd(2 * PI); return [r * Math.cos(w), r * Math.sin(w)]; };
    this.owe = (this.owe || 0) + push * 230 * dt; while (this.owe > 1) { this.owe--; const [y, z] = mouth(); this.beam.push({ x: -1.02 - rnd(0.2), y, z, vy: rnd(0.35, -0.35), vz: rnd(0.35, -0.35), t: 0 }); }
    this.owe2 = (this.owe2 || 0) + (R.on ? (1 - R.power) * 55 * dt : 0); while (this.owe2 > 1) { this.owe2--; const [y, z] = mouth(); this.bits.push({ x: -1.02, y, z, vx: -rnd(1, 0.35), vy: rnd(0.25, -0.25), vz: rnd(0.25, -0.25), t: 0 }); }
    for (const p of this.beam) { p.t += dt; p.x -= 13 * dt; p.y += p.vy * dt; p.z += p.vz * dt; const a = clamp(1 - p.t / 0.62, 0, 1); if (n < lit.max) lit.set(n++, p.x, p.y, p.z, 0.02, -13, p.vy, p.vz, 0.66, 0.42, 1, 0.85 * a, 0.7); glow.add(p.x, p.y, p.z, 0.24 + 0.5 * p.t, 0.62 * a); } if (this.beam.length) this.beam = this.beam.filter(p => p.t < 0.62); if (this.p1 > 0.03) glow.add(-1.05, 0, 0, 0.42, 2.6 * this.p1);
    for (const p of this.bits) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (d < dust.max) dust.set(d++, p.x, p.y, p.z, 0.026, 0, 0, 0, 0.66, 0.75, 0.9, clamp(2.2 - p.t * 1.3, 0, 1), 0.2); } if (this.bits.length) this.bits = this.bits.filter(p => p.t < 1.7);
    // The rocket's bang, a last cough, and its lamp, seen from afar.
    const fl = this.flame; if (this.run && R.t < LANE.bang) { this.owe3 = (this.owe3 || 0) + 260 * dt; while (this.owe3 > 1) { this.owe3--; const w = rnd(2 * PI), q = rnd(1); fl.push({ x: R.gap - 1.15, y: 0.05 + 0.1 * Math.cos(w), z: SIDE + 0.1 * Math.sin(w), vx: -rnd(9, 5), vy: Math.cos(w) * q * 2, vz: Math.sin(w) * q * 2, t: 0, l: rnd(0.55, 0.3) }); } } else if (this.run && R.t < LANE.bang + 2.2 && Math.random() < dt * 9) fl.push({ x: R.gap - 1.15, y: 0.05, z: SIDE, vx: R.vr - V - rnd(2, 0.8), vy: rnd(0.4, -0.2), vz: rnd(0.3, -0.3), t: 0, l: rnd(1.4, 0.8), smoke: true });
    for (const p of fl) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const q = p.t / p.l; if (q >= 1) continue; if (p.smoke) { if (d < dust.max) dust.set(d++, p.x, p.y, p.z, 0.08 + 0.22 * q, 0, 0, 0, 0.72, 0.70, 0.76, 0.5 * (1 - q), 0); } else if (f < fire.max) fire.set(f++, p.x, p.y, p.z, 0.13 + 0.38 * q, 0, 0, 0, 1, mix(0.82, 0.30, q), mix(0.5, 0.06, q), 0.75 * (1 - q), 1); } if (fl.length) this.flame = fl.filter(p => p.t < p.l);
    if (this.flash > 0 && f < fire.max) fire.set(f++, R.gap - 1, 0.1, SIDE, 2.6 * (1.3 - this.flash), 0, 0, 0, 1, 0.62, 0.25, 0.8 * this.flash, 1); if (this.it > 0.2 && f < fire.max && R.gap > 12 && R.gap < 240) fire.set(f++, R.gap + 0.1, 0.9, SIDE, 0.10 + 0.007 * R.gap, 0, 0, 0, 1, 0.25, 0.15, 0.25 + 0.5 * blink, 1);
    // Dust that shows how fast you are.
    for (const p of this.specks) { p.x -= V * dt; if (p.x < -12) { p.x += 38; p.y = rnd(5, -3.5); p.z = rnd(3.5, -9); } if (V > 1 && d < dust.max) dust.set(d++, p.x, p.y, p.z, 0.010, -V, 0, 0, 0.92, 0.90, 1, 0.42 * soft(1, 9, V) * soft(26, 14, p.x), 0.6); }
    this.conf.update(dt); glow.end(); lit.count = n; fire.count = f; dust.count = d; lit.sync(); fire.sync(); dust.sync(); for (const x of this.fx.items) x.update(dt); this.fx.settle();
  }
  ui() {
    const { R, L, dial } = this; dial.gaze.setAttribute('transform', `rotate(${(-R.panel).toFixed(1)})`); dial.sun.setAttribute('transform', `translate(${(Math.cos(R.sun * D) * 49).toFixed(1)} ${(-Math.sin(R.sun * D) * 49).toFixed(1)})`); dial.sun.style.opacity = 0.25 + 0.75 * R.light; dial.cone.style.fill = R.light < 0.5 ? '#8fa3c8' : R.off < 15 ? '#7fe07a' : R.off < 40 ? '#ffd35c' : '#ff7d5c'; this.tank.set(R.xe * 100); this.tank.warn(R.xe < 0.25); this.engine.el.classList.toggle('dry', R.xe <= 0);
    const w = this.wayEl, g = Math.round(R.gap); if (w && this.run) { w.me.style.left = `${clamp(R.x / R.len, 0, 1) * 100}%`; w.it.style.left = `${clamp(R.xr / R.len, 0, 1) * 100}%`; const t = tongue(`${-g} m ahead!`); w.gap.hidden = g >= 0; if (g < 0 && w.gap.innerHTML !== t) w.gap.innerHTML = t; }
    const q = L.tags.get('gap'); if (q) { const t = tongue(`${g} m ahead`), b = q.e.firstChild; if (b.innerHTML !== t) b.innerHTML = t; q.e.style.opacity = g > 5 && g < 235 ? 1 : 0; }
  }
  result() { const R = this.R, x = Math.round(R.xe * 100); return this.done ? `Past the rocket after ${Math.round(R.passed)} seconds, with ${x >= 25 ? 'more than a quarter of the xenon' : x > 1 ? 'a little xenon' : 'an empty flask'}${x > 1 ? ' left' : ''}.` : ''; }
  dispose() { this.leave(); this.shut?.remove(); this.fx?.dispose(); for (const l of this.rings || []) l.bulbs.dispose(); }
}

// ---------- The two pucks: toys to push over the ice, with an engine at the back ----------
const BODY = [[0, -0.17], [0.44, -0.17], [0.56, -0.145], [0.635, -0.07], [0.645, 0], [0.635, 0.07], [0.56, 0.145], [0.44, 0.17], [0, 0.17]], BAND = [[0.63, -0.05], [0.662, -0.04], [0.668, 0], [0.662, 0.04], [0.63, 0.05]];
const back = (pts, n = 32) => lathe(pts, n).rotateZ(PI / 2);   // turned so that its height runs backwards, along -x
function ionPuck() {
  const g = new THREE.Group(), cream = P('#f3e7d0'), violet = P('#8a5cf0'), alu = P('#c9cdd2', { metalness: 0.3 }), steel = P('#6d747d'), brass = P('#d9a441', { metalness: 0.4 }), red = P('#d93a2b'), blue = P('#3f6fd0'), grid = P('#3a2468', { emissive: '#b070ff', emissiveIntensity: 0.1 }), cell = P('#1d3f9c', { roughness: 0.85, emissive: '#6fb0ff', emissiveIntensity: 0.05 });
  mesh(lathe(BODY, 44), cream, g); mesh(lathe(BAND, 44), violet, g);
  // The engine: a drum with magnets round it, the grid glowing at its end.
  mesh(back([[0, 0.50], [0.30, 0.50], [0.33, 0.54], [0.33, 0.92], [0.36, 0.94], [0.36, 1.0], [0.29, 1.01], [0.28, 0.985]]), alu, g); at(mesh(new THREE.CylinderGeometry(0.288, 0.288, 0.03, 40).rotateZ(PI / 2), brass, g), -0.985, 0, 0); { const H = []; for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) { const y = (a + b / 2) * 0.056, z = b * 0.0485; if (Math.hypot(y, z) < 0.262) H.push([y, z]); } const I = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0195, 14).rotateY(-PI / 2), grid, H.length), m = new THREE.Matrix4(); H.forEach(([y, z], i) => I.setMatrixAt(i, m.makeTranslation(-1.0025, y, z))); I.frustumCulled = false; g.add(I); } for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + 0.2; at(mesh(new THREE.BoxGeometry(0.17, 0.07, 0.12), i % 2 ? red : blue, g), -0.72, Math.cos(a) * 0.35, Math.sin(a) * 0.35).rotation.x = a; }
  // The flask of xenon in front.
  mesh(lathe([[0.17, 0.16], [0.20, 0.17], [0.20, 0.22], [0.16, 0.25]], 28), brass, g).position.x = 0.30; const gas = P('#6a3cf0', { transparent: true, opacity: 0.8, roughness: 0.5 }); at(mesh(new THREE.SphereGeometry(0.205, 26, 18), gas, g, false), 0.30, 0.43, 0); at(mesh(new THREE.SphereGeometry(0.235, 28, 20), P('#cfe7f5', { transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }), g, false), 0.30, 0.43, 0);
  // A fork that holds the panel at both ends, so that it can turn all the way round.
  const c = new THREE.CatmullRomCurve3([[AXLE, -0.97], [0.86, -0.97], [0.74, -0.92], [0.70, -0.80], [0.70, 0], [0.70, 0.80], [0.74, 0.92], [0.86, 0.97], [AXLE, 0.97]].map(p => new THREE.Vector3(-0.10, p[0], p[1])), false, 'centripetal'); mesh(new THREE.TubeGeometry(c, 60, 0.032, 10), steel, g); at(mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.56, 16), steel, g), -0.10, 0.42, 0); for (const s of [-1, 1]) at(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 18).rotateX(PI / 2), brass, g), -0.10, AXLE, 0.955 * s);
  const panel = new THREE.Group(); panel.position.set(-0.10, AXLE, 0); g.add(panel); const frame = P('#eef0ee'), bar = (w, h, d, x, y, z) => at(mesh(new THREE.BoxGeometry(w, h, d), frame, panel), x, y, z); mesh(new THREE.BoxGeometry(0.80, 0.02, 1.74), P('#1b2c50'), panel); at(mesh(new THREE.BoxGeometry(0.80, 0.014, 1.74), P('#eda23c'), panel), 0, -0.018, 0); for (const s of [-1, 1]) { bar(0.05, 0.062, 1.82, 0.42 * s, 0, 0); bar(0.88, 0.062, 0.05, 0, 0, 0.885 * s); } bar(0.80, 0.055, 0.035, 0, 0, 0); at(mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.86, 12).rotateX(PI / 2), steel, panel), 0, -0.035, 0);
  const sh = new THREE.Shape(), w = 0.088, k = 0.026; [[-w + k, -w], [w - k, -w], [w, -w + k], [w, w - k], [w - k, w], [-w + k, w], [-w, w - k], [-w, -w + k]].forEach((p, i) => i ? sh.lineTo(...p) : sh.moveTo(...p)); const I = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false }).rotateX(-PI / 2).translate(0, 0.012, 0), cell, 32), m = new THREE.Matrix4(); let i = 0; for (let a = 0; a < 4; a++) for (let b = 0; b < 8; b++) I.setMatrixAt(i++, m.makeTranslation(-0.288 + a * 0.192, 0, (b < 4 ? -0.773 : 0.197) + (b % 4) * 0.192)); I.receiveShadow = true; I.frustumCulled = false; panel.add(I);
  return { g, panel, cell, grid, gas };
}
function rocketPuck() {
  const g = new THREE.Group(), red = P('#d93a2b'), cream = P('#f3e7d0'), steel = P('#6d747d'), iron = P('#3a3d44'), brass = P('#d9a441', { metalness: 0.4 }), lamp = P('#ff5a3c', { emissive: '#ff3a1c', emissiveIntensity: 0.4 }); mesh(lathe(BODY, 44), red, g); mesh(lathe(BAND, 44), cream, g);
  at(mesh(back([[0, -0.62], [0.12, -0.60], [0.24, -0.50], [0.31, -0.34], [0.33, -0.14], [0.33, 0.34], [0.29, 0.48], [0.18, 0.55], [0, 0.56]], 36), cream, g), 0, 0.46, 0); for (const x of [-0.24, 0.22]) at(mesh(back([[0.325, -0.045], [0.345, -0.035], [0.345, 0.035], [0.325, 0.045]], 36), red, g), x, 0.46, 0);
  mesh(back([[0.10, 0.52], [0.13, 0.60], [0.10, 0.70], [0.14, 0.80], [0.22, 0.92], [0.33, 1.12], [0.345, 1.16], [0.32, 1.16], [0.20, 0.94], [0.10, 0.80], [0, 0.78]], 36), iron, g).position.y = 0.05; mesh(back([[0.16, 0.48], [0.2, 0.52], [0.2, 0.60], [0.14, 0.64]], 28), brass, g).position.y = 0.05; const pipe = new THREE.CatmullRomCurve3([[-0.40, 0.62, 0.18], [-0.62, 0.56, 0.20], [-0.72, 0.38, 0.17], [-0.66, 0.20, 0.10]].map(p => new THREE.Vector3(...p))); mesh(new THREE.TubeGeometry(pipe, 24, 0.035, 9), steel, g);
  at(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 16), steel, g), 0.1, 0.82, 0); at(mesh(new THREE.SphereGeometry(0.07, 18, 12), lamp, g), 0.1, 0.89, 0); return { g, lamp };
}
// The finish: a ring of black and cream squares, two rows of them.
function finish() {
  const g = new THREE.Group(), n = 48, box = new THREE.BoxGeometry(0.26, 0.24, 2 * PI * 3.25 / n), both = ['#f3e7d0', '#2b2f38'].map(c => { const I = new THREE.InstancedMesh(box, P(c), n); I.frustumCulled = false; g.add(I); return I; }), m = new THREE.Matrix4(), at = [0, 0];
  for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) { const w = i / n * 2 * PI, k = (i + row) % 2; m.makeRotationX(w).setPosition(row * 0.26 - 0.13, 0.45 + Math.cos(w) * 3.25, Math.sin(w) * 3.25); both[k].setMatrixAt(at[k]++, m); } return g;
}
function css() {
  if (document.getElementById('gl-css-ionrace')) return; const e = document.createElement('style'); e.id = 'gl-css-ionrace'; e.textContent = `
  .ion-dial { position: relative; width: 172px; height: 172px; box-sizing: border-box; padding: 8px !important; touch-action: none; cursor: grab; outline: none; } .ion-dial svg { width: 100%; height: 100%; display: block; filter: drop-shadow(0 4px 12px rgba(10,18,30,.35)); } .ion-dial.held { cursor: grabbing; } .ion-dial .cone { fill: #7fe07a; fill-opacity: .62; } .ion-dial .plate { fill: #2450b4; stroke: #eef0ee; stroke-width: 1.5; }
  .ion-keys { position: absolute; left: 0; right: 0; bottom: -4px; display: flex; justify-content: space-between; pointer-events: none; } .ion-keys kbd { font: 600 13px/1 var(--round); color: #fff; background: rgba(20,30,44,.8); border-radius: 7px; padding: 5px 8px; }
  .gl .w-btn.big.ion-go { min-width: 158px; min-height: 86px; } .gl .ion-go.dry { opacity: .5; }
  .ion-way { position: relative; width: min(340px, 40vw); height: 8px; border-radius: 5px; background: linear-gradient(90deg, rgba(255,255,255,.35), rgba(255,255,255,.35)), repeating-linear-gradient(90deg, rgba(255,255,255,.5) 0 2px, transparent 2px 10%); } .ion-way::after { content: ''; position: absolute; right: -7px; top: -6px; width: 14px; height: 14px; border-radius: 50%; border: 4px solid var(--sun); box-sizing: content-box; }
  .ion-way i { position: absolute; top: 50%; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; border: 3px solid #fff; box-sizing: border-box; } .ion-way .it { background: #e9553f; } .ion-way .me { background: #9a6bff; z-index: 1; } .gl-score .ion-gap { min-width: 122px; text-align: right; color: #8bea8a; white-space: nowrap; } .gl-score .ion-gap[hidden] { display: none; }
  .ion-wipe { position: fixed; inset: 0; z-index: 13; pointer-events: none; }
  @media (max-width: 900px), (max-height: 560px) { .ion-dial { width: 152px; height: 152px; padding: 6px !important; } .ion-way { width: 44vw; } .gl-score .ion-gap { min-width: 106px; } .ion-way i { width: 18px; height: 18px; margin: -9px 0 0 -9px; } .gl .w-btn.big.ion-go { min-width: 128px; min-height: 88px; } }
  @media (max-height: 560px) { .ion-way { width: 22vw; } .gl-score .ion-gap { position: absolute; left: calc(100% + 6px); min-width: 0; padding: 10px 14px; border-radius: 20px; background: var(--glass); } }
  @media (max-width: 900px), (max-height: 560px) { .gl .ion-tank .w-lab { font-size: 14px; letter-spacing: -.2px; } }
  @media (max-height: 560px) { .gl .ion-tank .w-lab { font-size: 13px; margin: 0 -9px; text-align: center; } }
  @media (pointer: coarse) { .ion-keys { display: none; } }`; document.head.append(e);
}
