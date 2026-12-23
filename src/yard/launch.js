// The way out: the train whistles and rolls off, the arms swing in, and the camera goes down to the rocket and looks up. While only the rocket, the tower
// and the sky are in the picture, train and crane vanish; then the camera draws back to exactly the place where the flight's own camera begins.
import * as THREE from 'three';
import { weigh, makeStack } from '../sim/parts.js';
import { DECK } from './stack.js';
import { smoother } from '../garage/rig.js';

const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
export class Launch {
  constructor(yard) { this.yard = yard; this.on = false; }
  start(ids) {
    const Y = this.yard, L = Y.page, X = Y.X, W = weigh(makeStack(ids).parts), pad = Y.game.pad; this.on = true; this.t = 0; this.ids = ids; this.sent = this.held = false; L.root.classList.add('yd-off'); L.show([L.test, L.go, L.help], false); L.say('Hold on to your hat!'); L.play('checkpoint', 0.5); L.play('takeoff', 0.18, 1.6); Y.stack.firm = true; Y.stack.aim(); Y.signs.show(false); Y.train.away = true; Y.train.top = 46; Y.train.goal = Y.train.scroll + 62; Y.train.pace = 1.15; this.whistle();
    // the flight's first shot (rocketGame.shot(), a rocket held by its clamps): from there on its own camera takes over
    const H = Math.max(9, W.top), up = innerHeight > innerWidth, az = 33 * D, el = 1.5 * D, d = (H * 1.55 + 13) * (up ? 1.5 : 1), at = new THREE.Vector3(1.5, DECK + W.cm + H * 0.06 + 1.5, 0), end = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(at); this.fovEnd = 48; if (up) at.y -= d * Math.tan(24 * D) * 0.2; this.end = { p: end, a: at };
    const here = Y.rig.here.clone(), aim = Y.rig.aim.clone(), f0 = Y.camera.fov, top = DECK + X.h, low = [7.2, 4.6, 13.4], v = q => [q.x, q.y, q.z], mid = here.clone().lerp(new THREE.Vector3(...low), 0.55); mid.y = Math.max(mid.y, 11);
    this.keys = [[0, v(here), v(aim), f0], [1.15, v(mid), [0, DECK + X.h * 0.35, 0], 40], [2.35, low, [0, Math.min(top, DECK + X.h * 0.62), 0], 62], [3.05, [low[0] + 0.7, low[1] + 0.35, low[2] + 0.9], [0, Math.min(top + 1, DECK + X.h * 0.7), 0], 60], [4.5, v(end), v(at), 48]]; Y.rig.film([...this.keys, [200, v(end), v(at), 48]], null); this.gone = false; Y.rig.tyaw = Y.rig.tpitch = 0; Y.box0 = Y.box;
    this.arms = 0.9;
  }
  whistle() { const s = this.yard.sound, c = s.ctx; if (!c || s.muted) return; const t = c.currentTime; for (const [a, b] of [[0, 0.16], [0.24, 0.5]]) for (const f of [659, 784, 988]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 0.97, t + a); o.frequency.linearRampToValueAtTime(f, t + a + 0.05); g.gain.setValueAtTime(0, t + a); g.gain.linearRampToValueAtTime(0.05, t + a + 0.03); g.gain.setValueAtTime(0.05, t + a + b - 0.06); g.gain.linearRampToValueAtTime(0, t + a + b); o.connect(g).connect(s.master); o.start(t + a); o.stop(t + a + b + 0.05); } }
  update(dt) {
    if (!this.on) return; const Y = this.yard, pad = Y.game.pad, u0 = this.t; this.t += dt; if (u0 < this.arms && this.t >= this.arms) { pad.setRocket(this.ids, weigh(makeStack(this.ids).parts).top); pad.swing = 1; pad.want = 0; pad.turnArms(); Y.page.play('servo', 0.35, 0.7); }
    Y.box = lerp(26, 80, smoother(clamp((this.t - 0.6) / 3.4, 0, 1))); Y.focus.copy(this.tmp ||= new THREE.Vector3()).setFromMatrixPosition(Y.M).addScaledVector(Y.zenith, lerp(6, this.end.a.y - 1.5, smoother(clamp(this.t / 4, 0, 1))));
    if (!this.gone && this.t > 2.6) { this.gone = true; Y.train.g.visible = Y.crane.g.visible = false; for (const w of Y.train.wagons) for (const q of w.items) if (q) q.g.visible = false; Y.dust.clear(); Y.page.finishUp(); }
    if (this.gone) for (const w of Y.train.wagons) for (const q of w.items) if (q) q.g.visible = false; if (this.held && !this.sent) { this.sent = true; Y.o.onLaunch(this.ids); }
  }
  // From the last moment of the film on the camera stands exactly where the flight's own will begin; one picture later the flight begins.
  pin() { if (!this.on || this.t < this.keys.at(-1)[0]) return; const Y = this.yard, c = Y.camera, e = this.end; c.up.set(0, 1, 0).transformDirection(Y.M); c.position.copy(e.p).applyMatrix4(Y.M); c.lookAt(this.tmp.copy(e.a).applyMatrix4(Y.M)); c.fov = this.fovEnd; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.held = true; }
  // The flight has begun, but it may need a moment to put its own rocket on the pad: ours stands there until then.
  keep() {
    const Y = this.yard, game = Y.game, kept = new THREE.Group(); kept.matrixAutoUpdate = false; kept.matrix.copy(Y.M); for (const c of Y.stack.cells) if (c.has) { kept.add(c.has.g); c.has = null; } Y.scene.add(kept); kept.updateMatrixWorld(true);
    return done => { done(); const t0 = performance.now(); let n = 0; const look = () => { const there = game.f && game.view.group.visible && game.view.items.length, late = performance.now() - t0 > 6000 || !game.waiting && !game.f && performance.now() - t0 > 1500; if (there && ++n >= 1 || late) kept.removeFromParent(); else requestAnimationFrame(look); }; look(); };
  }
  dispose() { this.on = false; }
}
