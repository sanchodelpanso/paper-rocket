// Chase camera behind the plane, plus short cinematic moves: a swing-in at the start,
// a slow orbit after landing and a pull-back after a crash.
import * as THREE from 'three';
import { R, heightDir, clamp, smooth } from '../sim/planet.js';

const v = (o) => new THREE.Vector3(o.x, o.y, o.z);
// Moves pos after a goal that went from g0 to g1 in the last dt seconds, and keeps g1 for the next time. Worked out for a goal that moves on evenly, so the camera hangs back
// by the same distance whether a picture took 8 ms or 33: a plain lerp toward g1 hangs back less when a picture is late, and the plane lurched.
const chase = (pos, g0, g1, c, dt) => {
  if (!c || !(dt > 0)) { if (!c) pos.copy(g1); g0.copy(g1); return; }
  const e = Math.exp(-c * dt), lag = (1 - e) / (c * dt);
  for (const k of ['x', 'y', 'z']) pos[k] = g1[k] - (g1[k] - g0[k]) * lag - (g0[k] - pos[k]) * e;
  g0.copy(g1);
};
export class ChaseCam {
  constructor(camera) { this.cam = camera; this.upS = new THREE.Vector3(0, 1, 0); this.wild = 0; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.want = new THREE.Vector3(); this.wantLook = new THREE.Vector3(); this.mode = 'chase'; this.t = 0; this.ready = false; this.high = this.hs = this.hT = 0; }   // high: 0 to 1, how much of the view from the top of a leap (main.js sets it)
  fit(aspect) { this.cam.aspect = aspect; this.cam.fov = aspect < 1 ? 74 : 58; this.cam.updateProjectionMatrix(); this.far = aspect < 1 ? 1.5 : 1; this.low = aspect > 1.9; }
  cue(mode) { this.mode = mode; this.t = 0; }
  update(dt, P) {
    this.t += dt;
    const p = v(P.p), up = v(P.up), nose = v(P.fwd), bup = v(P.bup);
    // Aerobatics (steep nose, a big bank, upside down): the camera rides with the plane instead of the horizon.
    const wild = Math.max(smooth(30, 55, Math.abs(P.pitchDeg)), smooth(65, 100, Math.abs(P.roll360 ?? P.bank)));
    this.wild = this.ready ? this.wild + (wild - this.wild) * (1 - Math.exp(-dt * (wild > this.wild ? 4 : 1.5))) : wild;
    // Follow the flight path when fast, the nose when slow; in calm flight keep it level with the horizon.
    let dir = nose.clone();
    if (P.speed > 6) dir.lerp(v(P.v).normalize(), clamp((P.speed - 6) / 20, 0, 0.7));
    dir.addScaledVector(up, -dir.dot(up) * 0.6 * (1 - this.wild)).normalize();
    // The camera's "up": mostly the sky in calm flight, the plane's own up in aerobatics. Smoothed, and kept square to dir.
    const wantUp = up.clone().lerp(bup, Math.max(0.18, this.wild));
    if (!this.ready) this.upS.copy(wantUp);
    this.upS.lerp(wantUp, 1 - Math.exp(-dt * 3));
    const camUp = this.upS.clone().addScaledVector(dir, -this.upS.dot(dir));
    if (camUp.lengthSq() < 1e-4) camUp.copy(bup);
    camUp.normalize();
    const side = new THREE.Vector3().crossVectors(dir, camUp).normalize();
    const dist = (15.5 + P.speed * 0.05) * (this.far || 1), height = (3.8 + P.speed * 0.02) * (this.far || 1);
    let want = p.clone().addScaledVector(dir, -dist).addScaledVector(camUp, height);
    let look = p.clone().addScaledVector(dir, 12).addScaledVector(camUp, 0.3);
    let c = 4.5;   // how fast the camera catches up, per second; 0: it is there at once
    if (this.mode === 'intro') {         // swing round from the side to behind, 2.6 s
      const a = (1 - Math.min(1, this.t / 2.6)) * 1.6, e = Math.min(1, this.t / 2.6);
      const off = dir.clone().multiplyScalar(-Math.cos(a)).addScaledVector(side, Math.sin(a)).multiplyScalar(dist + 6 * (1 - e));
      want = p.clone().add(off).addScaledVector(up, height + 2 * (1 - e)); look = p.clone().addScaledVector(up, 1); c = 0;
      if (this.t > 2.6) this.mode = 'chase';
    } else if (this.mode === 'orbit') {   // slow victory orbit
      const a = this.t * 0.35, off = dir.clone().multiplyScalar(-Math.cos(a)).addScaledVector(side, Math.sin(a)).multiplyScalar(16);
      want = p.clone().add(off).addScaledVector(up, 5); look = p.clone().addScaledVector(up, 1); c = 2;
    } else if (this.mode === 'crash') {
      want = this.pos.clone().addScaledVector(up, dt * 2).addScaledVector(dir, -dt * 3); look = p; c = 0;
    }
    // Coasting high above the air, the horizon lies far below (31° at 1,000 m) and a level camera sees only empty sky.
    // So it backs off to one side, drifts slowly round, and looks down past the jet at the round Earth.
    if (!this.ready) { this.hs = 0; this.hT = 0; }
    this.hs += ((this.mode === 'chase' ? this.high : 0) - this.hs) * (1 - Math.exp(-dt * 1.1));
    if (this.hs > 0.004) {
      this.hT += dt * this.hs;
      const e = smooth(0, 1, this.hs), flat = dir.clone().addScaledVector(up, -dir.dot(up)).normalize(), right = new THREE.Vector3().crossVectors(flat, up);
      const yaw = 0.2 + Math.min(this.hT * 0.045, 0.75), away = flat.multiplyScalar(Math.cos(yaw)).addScaledVector(right, Math.sin(yaw)), dip = Math.acos(R / Math.max(P.r, R + 1));
      const along = a => away.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)), vel = v(P.v);   // a level direction, tilted by a
      const w2 = p.clone().addScaledVector(along(this.low ? 0.2 - dip : 0.24 - dip), -25 * (this.far || 1)).addScaledVector(vel, 1 / 4.5), l2 = w2.clone().addScaledVector(along((this.low ? 0.15 : 0.09) - dip), 40).addScaledVector(vel, 1 / 7.2 - 1 / 4.5);   // the horizon a little below the middle, the jet above it (lower on a phone, where the cards take the top); the velocity makes up for the camera's lag
      want.lerp(w2, e); look.lerp(l2, e); camUp.lerp(up, e).normalize();
    } else this.hT = 0;
    // Towing a banner: farther back and to one side, so that plane, cloth and what it is shown to are all in the picture. tow: { yaw (rad, + = looks to the right), dist, lift }, set by main.js.
    if (!this.ready) { this.ts = this.tow ? 1 : 0; this.tw = { yaw: 0, dist: 50, lift: 10, ...this.tow }; }
    this.ts += ((this.mode === 'chase' && this.tow ? 1 : 0) - this.ts) * (1 - Math.exp(-dt * 1.3)); if (this.tow) for (const k in this.tow) this.tw[k] += (this.tow[k] - this.tw[k]) * (1 - Math.exp(-dt * 0.9));
    if (this.ts > 0.004) {
      const e = smooth(0, 1, this.ts), T = this.tw, flat = dir.clone().addScaledVector(up, -dir.dot(up)).normalize(), right = new THREE.Vector3().crossVectors(flat, up), vel = v(P.v), away = flat.clone().multiplyScalar(Math.cos(T.yaw)).addScaledVector(right, Math.sin(T.yaw));
      const mid = p.clone().addScaledVector(flat, -12), w3 = mid.clone().addScaledVector(away, -T.dist).addScaledVector(up, T.lift).addScaledVector(vel, 1 / 4.5), l3 = mid.clone().addScaledVector(away, 26).addScaledVector(up, T.lift * 0.12).addScaledVector(vel, 1 / 7.2);
      want.lerp(w3, e); look.lerp(l3, e); camUp.lerp(up, e).normalize();
    }
    if (this.ready !== true) { if (!this.ready) { this.pos.copy(want); this.look.copy(look); } this.want.copy(want); this.wantLook.copy(look); this.ready = true; }   // 'here': pos and look are set, go on from there
    chase(this.pos, this.want, want, c, dt); chase(this.look, this.wantLook, look, c * 1.6, dt);
    // Never dip into the ground.
    const r = this.pos.length(), u = this.pos.clone().divideScalar(r), g = R + heightDir(u.x, u.y, u.z) + 1.5;
    if (r < g) this.pos.copy(u.multiplyScalar(g));
    this.cam.position.copy(this.pos);
    this.cam.up.copy(this.mode === 'chase' ? camUp : up);
    this.cam.lookAt(this.look);
  }
}
