// The camera of rocket flights. It stands at the side of the flight plane, so leaning right looks like leaning right, and it
// is described by a few numbers: az (degrees from the side toward the front), el (degrees up), d (metres), up / ahead (where
// it looks, metres from the ship), fov, mix (0 looks at the ship, 1 at fr.other, such as a satellite it just let go), globe (0 at
// the ship … 1 far away, where fr.globe says: { at, up, side, fwd, el, d }; the zoom goes ten times farther every moment). Shots are such numbers; the camera glides from one to the next. Drag to look around.
import * as THREE from 'three';
import { D2R, clamp } from '../sim/planet.js';
import { quake } from './quake.js';

const KEYS = ['az', 'el', 'd', 'up', 'ahead', 'fov', 'mix', 'globe'], P = new THREE.Vector3(), L = new THREE.Vector3(), D = new THREE.Vector3(), T = new THREE.Vector3(), U = new THREE.Vector3(), Q = new THREE.Quaternion(), SAME = new THREE.Quaternion(), SHAKE = [0, 0, 0];
export class FlightCam {
  constructor(camera, el) {
    this.camera = camera; this.now = { az: 30, el: 4, d: 34, up: 6, ahead: 0, fov: 50, mix: 0, globe: 0 }; this.vel = Object.fromEntries(KEYS.map(k => [k, 0])); this.drag = { az: 0, el: 0, z: 1 }; this.shake = 0; this.hold = null; this.active = false; this.idle = 9; let id = null, x = 0, y = 0; const pts = new Map(); let pinch = 0;
    el.addEventListener('pointerdown', e => { if (!this.active) return; pts.set(e.pointerId, [e.clientX, e.clientY]); id = e.pointerId; x = e.clientX; y = e.clientY; try { el.setPointerCapture(id); } catch {} });
    el.addEventListener('pointermove', e => { if (!this.active || !pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size > 1) { const [p, q] = [...pts.values()], l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinch) this.zoom(pinch / l); pinch = l; return; } if (e.pointerId !== id) return; this.drag.az -= (e.clientX - x) * 0.32; this.drag.el = clamp(this.drag.el + (e.clientY - y) * 0.25, -80, 80); x = e.clientX; y = e.clientY; this.idle = 0; });
    const end = e => { pts.delete(e.pointerId); pinch = 0; if (e.pointerId === id) id = null; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('wheel', e => { if (this.active) this.zoom(Math.exp(Math.sign(e.deltaY) * 0.09)); }, { passive: true });
  }
  zoom(k) { this.drag.z = clamp(this.drag.z * k, 0.35, 4); this.idle = 0; }
  cut(shot) { for (const k of KEYS) { if (shot[k] !== undefined) this.now[k] = shot[k]; this.vel[k] = 0; } this.drag = { az: 0, el: 0, z: 1 }; this.hold = null; }
  // Stay where the camera is now (on the ground) for `secs`, then glide after the ship. eyes: it also looks where it looks now, through the same lens, and eases over from there.
  stay(secs, glide = 2.2, eyes = false) { this.hold = { pos: this.camera.position.clone(), t: 0, secs, glide, eyes: eyes ? this.camera.quaternion.clone() : null, fov: this.camera.fov, s: 0 }; }
  // fr: { pos, up, fwd, side } of the ship in the world · shot: the numbers to glide to, tau: how slowly (s) · floor(p): lowest height above the centre of the world under p
  update(dt, fr, shot, floor = null) {
    const n = this.now, tau = shot.tau || 0.9, w = 2.2 / tau, g = this.drag; this.idle += dt; if (this.idle > 6 && !shot.keep) { const f = Math.exp(-dt * 0.8); g.az *= f; g.el *= f; g.z = 1 + (g.z - 1) * f; }
    for (const k of KEYS) { let e = (shot[k] ?? (k === 'fov' ? 50 : 0)) - n[k]; if (k === 'az') { e = ((e + 180) % 360 + 360) % 360 - 180; } const a = w * w * e - 2 * w * this.vel[k]; this.vel[k] += a * dt; n[k] += this.vel[k] * dt; }
    const az = (n.az + g.az) * D2R, el = clamp(n.el + g.el, -88, 88) * D2R, d = n.d * g.z; D.copy(fr.up).multiplyScalar(Math.sin(el)).addScaledVector(fr.side, Math.cos(el) * Math.cos(az)).addScaledVector(fr.fwd, Math.cos(el) * Math.sin(az)); L.copy(fr.eye || fr.pos); if (n.mix > 0.002 && fr.other) L.lerp(fr.other, Math.min(1, n.mix)); L.addScaledVector(fr.up, n.up).addScaledVector(fr.fwd, n.ahead); P.copy(L).addScaledVector(D, d); U.copy(fr.up);
    const G = n.globe > 1e-4 && fr.globe; if (G) { const q = clamp(n.globe, 0, 1), far = G.d * g.z, l = Math.exp(Math.log(d) * (1 - q) + Math.log(far) * q), e = q * q * (3 - 2 * q), a = g.az * D2R, b = clamp(G.el + g.el, -88, 88) * D2R; T.copy(G.up).multiplyScalar(Math.sin(b)).addScaledVector(G.side, Math.cos(b) * Math.cos(a)).addScaledVector(G.fwd, Math.cos(b) * Math.sin(a)); D.lerp(T, e).normalize(); L.lerp(G.at, clamp((l - d) / (far - d), 0, 1)); U.lerp(G.up, e).normalize(); P.copy(L).addScaledVector(D, l); }
    const h = this.hold; if (h) { h.t += dt; const k = clamp((h.t - h.secs) / h.glide, 0, 1), s = k * k * k * (k * (6 * k - 15) + 10); P.lerpVectors(h.pos, P, s); h.s = s; if (k >= 1) this.hold = null; }
    if (floor) { const m = floor(P), l = P.length(); if (l < m) P.multiplyScalar(m / l); } this.camera.position.copy(P); this.camera.up.copy(U); this.t = (this.t || 0) + dt; if (this.shake > 0.001) { const s = quake(this.t, this.shake * d * 0.0011, SHAKE); L.x += s[0]; L.y += s[1]; L.z += s[2]; }
    if (this.camera.aspect < 1) L.addScaledVector(U, -P.distanceTo(L) * Math.tan(n.fov * D2R / 2) * 0.2);   // a screen held upright: the ship a little above the middle, over the controls
    this.camera.lookAt(L); let fov = n.fov;
    if (h?.eyes) { h.off ||= h.eyes.clone().multiply(Q.copy(this.camera.quaternion).invert()); h.wide ??= h.fov - n.fov; this.camera.quaternion.premultiply(Q.slerpQuaternions(h.off, SAME, h.s)); fov += h.wide * (1 - h.s); }   // what the first picture would jump by, fading away
    if (Math.abs(this.camera.fov - fov) > 0.02) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }
}
