// The plane as it is drawn. The physics moves it in steps of 1/120 s, but a picture comes whenever the screen wants one: some
// pictures hold two steps, some one or three. Drawn at its last step, the plane jumped back and forth by up to 0.7 m against the
// smoothly moving camera, and that looked like trembling. So every picture shows it between the last two steps, exactly as far
// along as the clock is. It is the plane itself (all its numbers are there), only place, direction and speed are the blended ones.
//   const seen = drawnPlane(plane); after each physics step seen.step(); once a picture seen.at(k), k: 0 the step before … 1 the last one
// Everything that is drawn or looks at the plane reads this one: model, cameras, arrows, smoke, shadow. The rules of the game read the plane.
const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
const unit = v => { const l = Math.hypot(v.x, v.y, v.z) || 1; v.x /= l; v.y /= l; v.z /= l; return v; };
const turn = (a, b, k) => {   // between two attitudes
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -k : k, j = 1 - k, q = { x: a.x * j + b.x * s, y: a.y * j + b.y * s, z: a.z * j + b.z * s, w: a.w * j + b.w * s }, l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  q.x /= l; q.y /= l; q.z /= l; q.w /= l; return q;
};
const PLACES = ['p', 'v'], WAYS = ['up', 'fwd', 'bup', 'right'], NUMBERS = ['r', 'alt', 'agl', 'speed', 'vRad', 'pitchDeg', 'bank'];

export function drawnPlane(plane) {
  const seen = Object.create(plane); let a = null, b = null;
  const now = () => { const s = { q: plane.q, roll360: plane.roll360 }; for (const k of PLACES) s[k] = plane[k]; for (const k of WAYS) s[k] = plane[k]; for (const k of NUMBERS) s[k] = plane[k]; return s; };
  const far = (s, t) => Math.hypot(s.p.x - t.p.x, s.p.y - t.p.y, s.p.z - t.p.z) > 8 || s.fwd.x * t.fwd.x + s.fwd.y * t.fwd.y + s.fwd.z * t.fwd.z < 0.8;   // it was put somewhere else: nothing to blend
  seen.step = () => { a = b; b = now(); if (!a || far(a, b)) a = b; };
  seen.at = k => {
    if (!b || b.p !== plane.p) a = b = now();   // placed since the last step
    k = Math.min(1, Math.max(0, k));
    for (const n of PLACES) seen[n] = mix(a[n], b[n], k);
    for (const n of WAYS) seen[n] = unit(mix(a[n], b[n], k));
    for (const n of NUMBERS) seen[n] = a[n] + (b[n] - a[n]) * k;
    seen.q = turn(a.q, b.q, k); let d = b.roll360 - a.roll360; if (d > 180) d -= 360; if (d < -180) d += 360; seen.roll360 = a.roll360 + d * k;
    return seen;
  };
  seen.at(1); return seen;
}
