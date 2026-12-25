// Test autopilot for Mission 1 (used by automated checks with ?auto): flies the hoops and lands home.
import { M1, R, clamp, dirOf } from '../sim/planet.js';
import { HOOPS, ICE } from './mission1.js';
import { glideIn, roll as rollOn } from './planeFlight.js';

export function autopilot(P, mission) {
  // On the ice, and wherever somebody stands beside the plane.
  if (mission.busy || (mission.strip === ICE && mission.phase === 'ground')) return rollOn(P, mission);
  if (mission.toIce && mission.phase === 'air') return glideIn(P, mission.target(P), 112, ICE);
  const phase = mission.phase;
  let tp = null, bankT = 0, throttle = 0;
  if (phase === 'ground') { throttle = mission.flown ? 0 : 1; tp = !mission.flown && P.speed > 24 ? 11 : null; }
  else if (phase === 'air') {
    const homeward = mission.next >= M1.hoops.length;
    let T, altT;
    if (!homeward) {   // aim at a point in front of the hoop on its axis, so the plane lines up before it arrives
      const H = HOOPS[mission.next], dx = P.p.x - H.c[0], dy = P.p.y - H.c[1], dz = P.p.z - H.c[2];
      const side = dx * H.n[0] + dy * H.n[1] + dz * H.n[2], lead = side < 0 ? clamp(-side * 0.55, 0, 170) : 0;
      T = H.c.map((c, i) => c - H.n[i] * lead); altT = M1.hoops[mission.next].alt;
    }
    else {   // pure pursuit along the strip centreline, gliding down
      const sa = Math.max(M1.home.s0 - 200, Math.min(P.s - (P.s < 900 ? 170 : 260), 2000)), d = dirOf(sa, 0);
      T = [d[0] * R, d[1] * R, d[2] * R];
      altT = Math.max(0, (P.s - (M1.home.s1 - 15)) * 0.09) + 1.62;
    }
    const up = P.up, f = P.fwd, to = { x: T[0] - P.p.x, y: T[1] - P.p.y, z: T[2] - P.p.z };
    const k = to.x * up.x + to.y * up.y + to.z * up.z, tf = { x: to.x - up.x * k, y: to.y - up.y * k, z: to.z - up.z * k };
    const kf = f.x * up.x + f.y * up.y + f.z * up.z, ff = { x: f.x - up.x * kf, y: f.y - up.y * kf, z: f.z - up.z * kf };
    const cr = { x: ff.y * tf.z - ff.z * tf.y, y: ff.z * tf.x - ff.x * tf.z, z: ff.x * tf.y - ff.y * tf.x };
    let err = Math.atan2(cr.x * up.x + cr.y * up.y + cr.z * up.z, ff.x * tf.x + ff.y * tf.y + ff.z * tf.z) * 57.3;   // + = target to the left
    bankT = homeward ? clamp(err * 2.4, -25, 25) : clamp(err * 3, -60, 60);
    tp = clamp((clamp((altT - P.alt) * 1.0, -6, 6) - P.vRad) * 3 + 3, -14, 14);
    throttle = homeward ? clamp((108 - P.speed * 3.6) * 0.05 + (altT - P.alt) * 0.06, 0, 0.8) : clamp(((mission.next < M1.hoops.length - 1 ? 200 : 160) - P.speed * 3.6) * 0.04 + 0.5, 0, 1);   // slow enough to turn inside the hoops
    if (homeward && P.agl < 4 && P.s < M1.home.s1) { tp = 6; throttle = 0; bankT = 0; }
  }
  // Eased by how fast the nose is already rising: without that the stick slammed from stop to stop, and about one flight in
  // three ended in the sea, whichever way the smallest change of the land tipped it.
  const nose = phase === 'air' ? (P.om.x * P.right.x + P.om.y * P.right.y + P.om.z * P.right.z) * 57.3 : 0;
  const pitch = tp == null ? 0 : clamp((tp - P.pitchDeg) * 0.12 - nose * 0.02, -1, 1);
  let roll = phase === "air" ? clamp((P.bank - bankT) * 0.08 - (P.rollRate || 0) * 0.02, -1, 1) : 0;
  if (phase === 'rollout') {   // steer the tail wheel back to the centreline
    roll = clamp((P.vEast < 0 ? 1 : -1) * P.w * 0.1, -1, 1);   // heading home (toward -s), right is toward -w
  }
  if (Math.abs(roll) < 0.01) roll = 0;
  return { throttle, pitch, roll };
}
