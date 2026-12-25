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
const TURN = new THREE.Quaternion(), TMP = new THREE.Vector3(), LEAN = 12 * Math.PI / 180, SPIN = 2.6, TIP = 14 * Math.PI / 180, TIPS = [350, 1100];   // TIP: how far it looks down more high up, and between which heights (m) · LEAN: how far it leans with her when she stands on a wing tip · SPIN: rad/s
export class ChaseCam {
  constructor(camera) { this.cam = camera; this.upS = new THREE.Vector3(0, 1, 0); this.wild = 0; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.want = new THREE.Vector3(); this.wantLook = new THREE.Vector3(); this.mode = 'chase'; this.t = 0; this.ready = false; this.high = this.hs = this.hT = 0; }   // high: 0 to 1, how much of the view from the top of a leap (main.js sets it)
  fit(aspect) { this.cam.aspect = aspect; this.cam.fov = aspect < 1 ? 74 : 58; this.cam.updateProjectionMatrix(); this.far = aspect < 1 ? 1.5 : 1; this.low = aspect > 1.9; }
  cue(mode) { this.mode = mode; this.t = 0; }
  // Which way is up in the picture. While she rolls, the horizon stays where it is and she turns in front of it; the camera only leans a little with her, to one side and back to the other. (It used to roll after her,
  // a second late: the whole world whirled round at 300° a second, and stood askew when she had long levelled out.) In a loop it goes over the top with her: its up is carried along as the way ahead turns,
  // and only when the nose stands steep, or when both are upside down, does it follow her own back. So whoever half rolls out of a loop is rolled upright together with her.
  // It turns like something with weight: it starts softly, stops softly (a spring without a swing), and never faster than SPIN.
  upright(dt, P, dir, up, bup) {
    const U = this.upS, flat = v => v.addScaledVector(dir, -v.dot(dir)), sky = flat(up.clone()), far = sky.length();
    if (!this.ready) { if (far > 1e-3) U.copy(sky.divideScalar(far)); else U.copy(flat(bup.clone())).normalize(); this.way0 = dir.clone(); this.spin = 0; return U.clone(); }
    U.applyQuaternion(TURN.setFromUnitVectors(this.way0, dir)); this.way0.copy(dir); flat(U); if (U.lengthSq() < 1e-6) U.copy(flat(bup.clone())); U.normalize();
    const angle = v => Math.atan2(TMP.crossVectors(U, v).dot(dir), U.dot(v)), own = flat(bup.clone()), back = smooth(0.25, -0.1, U.dot(up)) * smooth(0.45, 0.1, bup.dot(up)), steep = smooth(0.62, 0.36, far), along = Math.max(steep, back);
    let a = 0;
    if (along < 1) { const lean = LEAN * Math.sin((P.roll360 ?? P.bank) * Math.PI / 180), t = angle(sky.normalize().applyAxisAngle(dir, -lean)); a += (Math.abs(t) > 2.4 && this.spin * t < 0 ? t - Math.sign(t) * 2 * Math.PI : t) * (1 - along); }   // nearly half round either way: go on the way it already turns
    if (along > 0 && own.lengthSq() > 0.01) a += angle(own) * along;
    const k = 3.6 + 1.6 * back, n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; let turned = 0;
    for (let i = 0; i < n; i++) { this.spin += (k * k * Math.max(-1.1, Math.min(1.1, a - turned)) - 2 * k * this.spin) * h; this.spin = Math.max(-SPIN, Math.min(SPIN, this.spin)); turned += this.spin * h; }
    U.applyAxisAngle(dir, turned); return U.clone();
  }
  update(dt, P) {
    this.t += dt;
    const p = v(P.p), up = v(P.up), nose = v(P.fwd), bup = v(P.bup);
    // Steep up or down, and over the top of a loop, the camera rides along with the plane instead of keeping its eyes on the horizon.
    const over = this.ready && this.upS.dot(up) < 0.1, wild = over ? 1 : smooth(30, 55, Math.abs(P.pitchDeg));
    this.wild = this.ready ? this.wild + (wild - this.wild) * (1 - Math.exp(-dt * (wild > this.wild ? 4 : 1.5))) : wild;
    // Follow the flight path when fast, the nose when slow; in calm flight keep it level with the horizon.
    let dir = nose.clone();
    if (P.speed > 6) dir.lerp(v(P.v).normalize(), clamp((P.speed - 6) / 20, 0, 0.7));
    dir.addScaledVector(up, -dir.dot(up) * 0.6 * (1 - this.wild)).normalize();
    // It looks a little toward where the way goes on (`toward`: degrees to turn, + = left, set by main.js for the flights with arrows in the sky).
    if (!this.ready) this.lean = 0; const lean = this.mode === 'chase' && this.toward != null ? clamp(this.toward * 0.3, -13, 13) * Math.PI / 180 * (1 - this.wild) : 0; this.lean += (lean - this.lean) * (1 - Math.exp(-dt * 1.4)); if (Math.abs(this.lean) > 1e-3) dir.applyAxisAngle(up, this.lean);
    const camUp = this.upright(dt, P, dir, up, bup);
    const side = new THREE.Vector3().crossVectors(dir, camUp).normalize();
    // High up the horizon lies far below (25° at 1,200 m), and a level camera sees mostly empty sky. So the whole camera tips over with height, up to 14°, round the plane: she stays where she is in the picture, and land and clouds
    // below her fill it. Not while she climbs, for then the way leads up out of the picture: it tips over when she levels out up there, slowly.
    if (!this.ready) this.tip = null; const tip = this.mode === 'chase' || this.mode === 'intro' ? TIP * smooth(...TIPS, p.length() - R) * (1 - this.wild) * (1 - 0.8 * smooth(0.04, 0.17, P.speed > 20 ? v(P.v).dot(up) / P.speed : 0)) : 0;
    this.tip = this.tip == null ? tip : this.tip + (tip - this.tip) * (1 - Math.exp(-dt * 0.7)); if (this.tip > 1e-3) { dir.applyAxisAngle(side, -this.tip); camUp.applyAxisAngle(side, -this.tip); }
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
    } else if (this.mode === 'visit') {   // a stop with people: from ahead and to the left, so that the hut behind the right wing is in the picture (view/airfield.js)
      const a = -0.72 + 0.2 * Math.sin(this.t * 0.22), off = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).multiplyScalar(15.5 * (this.far || 1));
      want = p.clone().add(off).addScaledVector(up, 3.6); look = p.clone().addScaledVector(side, 3).addScaledVector(up, 1.1); c = this.t < 0.2 ? 0 : 2.4;
    } else if (this.mode === 'load') {   // at Kilimanjaro: from behind and above, down the whole strip (view/trips/kili.js)
      want = p.clone().addScaledVector(dir, -25 * (this.far || 1)).addScaledVector(up, 12.5).addScaledVector(side, 3); look = p.clone().addScaledVector(dir, 46).addScaledVector(up, this.low ? -17 : -8); c = 2;
    } else if (this.mode === 'crash') {
      want = this.pos.clone().addScaledVector(up, dt * 2).addScaledVector(dir, -dt * 3); look = p; c = 0;
    }
    // Coasting high above the air, the horizon lies far below (33° at 2,300 m) and a level camera sees only empty sky.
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
