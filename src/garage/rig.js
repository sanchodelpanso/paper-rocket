// The camera in the garage. A view says what must be seen: { at: [x, y, z], w, h: metres that have to fit around it, az, el: degrees round
// (0: from the door looking in, 90: from +x) and up, fov, whole: true if no part of it may lie under the caption (else its lower edge may, a little) }. go() glides there; the player may look round a little by dragging.
// The free part of the screen (what captions and controls leave over) is what the view is fitted into.
import * as THREE from 'three';

const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
// Goes after a goal that was at g0 a picture ago and is at g1 now, c: how eagerly. Worked out for a goal that moves on evenly, so it hangs back by the same distance whether a picture took 8 ms or 33
// (`x += (goal - x) * k` hangs back less when a picture is late, and whatever is followed lurches in the picture).
export const after = (x, g0, g1, c, dt) => { if (!(dt > 0)) return x; const e = Math.exp(-c * dt), lag = (1 - e) / (c * dt); return g1 - (g1 - g0) * lag - (g0 - x) * e; };
export const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);
export class Rig {
  constructor(camera, M) {   // M: the frame everything is written in (stage.js)
    this.cam = camera; this.M = M; this.low = 0.35;   /* low: how close the camera may come to the floor */ this.v = { at: new THREE.Vector3(0, 2, 0), az: 0, el: 8, d: 12, fov: 38, x: 0, y: 0 }; this.from = null; this.view = null; this.t = 1; this.sec = 1; this.t0 = 0;
    this.yaw = this.pitch = 0; this.tyaw = this.tpitch = 0; this.zoom = 1; this.limit = [38, 9, 34]; this.free = [0, 0, 0, 0]; this.aspect = 1.6; this.shake = 0; this.p = new THREE.Vector3(); this.a = new THREE.Vector3(); this.path = null; this.run = this.ahead = null; this.sway = 1; this.indoors = false; this.wall = 1;
  }
  // [left, right, top, bottom]: the share of the screen that cards cover on each side
  inset(l, r, t, b) { this.free = [l, r, t, b]; }
  solve(q) {   // a view → numbers to stand by
    const fov = q.fov ?? 38, [l, r, t, b] = this.free, fw = Math.max(0.3, 1 - l - r), fh = Math.max(0.3, 1 - t - b), T = Math.tan(fov * D / 2), d = Math.max((q.h ?? 3) / 2 / (T * fh), (q.w ?? 4) / 2 / (T * this.aspect * fw), q.min ?? 0);
    return { at: new THREE.Vector3(...q.at), az: q.az ?? 0, el: q.el ?? 8, d, fov, x: (l - r) / 2, y: (b - t) / 2 };
  }
  go(q, sec = 1.8) { this.view = q; this.path = null; this.run = null; if (sec <= 0) { this.v = this.solve(q); this.t = 1; return; } this.from = { ...this.v, at: this.v.at.clone() }; this.t = 0; this.sec = sec; this.tyaw = this.tpitch = 0; }
  // A film shot through places: [[t, [camera], [looks at], fov], …] in the garage's frame. Ends in the view given.
  film(keys, view, last = 2) { this.path = { keys, t: 0, view, last }; this.t = 1; }
  // ahead(dt): set by a lesson whose camera goes with something that moves. It moves that on before the camera looks for it: otherwise the camera is a picture late, and every late picture is a jerk.
  // Somebody else moves the camera: fn(dt, P, A, up) sets where it stands, what it looks at and what is up (garage's frame) and returns the lens. null: the rig takes over from where it is.
  lead(fn) { if (!fn && this.hand && this.here) { const P = this.here, A = this.aim, x = P.x - A.x, y = P.y - A.y, z = P.z - A.z, d = Math.hypot(x, y, z) || 1; this.v = { at: A.clone(), az: Math.atan2(x, z) / D, el: Math.asin(y / d) / D, d, fov: this.cam.fov, x: 0, y: 0 }; this.t = 1; this.yaw = this.pitch = this.tyaw = this.tpitch = 0; } this.run = null; this.hand = fn; this.path = null; }
  // The place itself moves (a lesson goes on elsewhere): the camera comes along at once, and nothing is to be seen of it.
  shift(x, y, z = 0) { const d = new THREE.Vector3(x, y, z), q = this.run; if (this.view) for (const [i, k] of ['x', 'y', 'z'].entries()) this.view.at[i] += d[k]; for (const a of new Set([this.v.at, this.from?.at, q?.v.at, q?.to.at])) a?.add(d); }
  get busy() { return this.t < 1 || !!this.path; }
  resize(w, h) { this.aspect = w / h; }
  look(dx, dy) { this.tyaw = clamp(this.tyaw - dx * 0.25, -this.limit[0], this.limit[0]); this.tpitch = clamp(this.tpitch + dy * 0.2, -this.limit[1], this.limit[2]); }
  wheel(k) { this.zoom = clamp(this.zoom * k, 0.55, 1.5); }
  // Where the camera stands and looks, in the garage's frame, for the numbers v.
  put(v, yaw, pitch, zoom, P, A) {
    const az = (v.az + yaw) * D, el = clamp(v.el + pitch, -12, 80) * D, d = v.d * zoom, c = Math.cos(el); A.copy(v.at); P.set(Math.sin(az) * c, Math.sin(el), Math.cos(az) * c).multiplyScalar(d).add(v.at);
    const T = Math.tan(v.fov * D / 2) * d, rx = Math.cos(az), rz = -Math.sin(az), sx = -v.x * 2 * T * this.aspect, sy = -v.y * 2 * T, ux = -Math.sin(az) * Math.sin(el), uy = c, uz = -Math.cos(az) * Math.sin(el);
    for (const q of [P, A]) { q.x += rx * sx + ux * sy; q.y += uy * sy; q.z += rz * sx + uz * sy; } if (P.y < this.low) P.y = this.low;
  }
  // How far the way from what it looks at to the camera is free (0 … 1): walls and the beams under the roof hold it back, the open door does not.
  room(A, P) {
    let t = 1; const cut = (a, p, w) => { if (p > w) t = Math.min(t, (w - a) / (p - a)); }; cut(A.y, P.y, 4.85); cut(A.x, P.x, 8.4); cut(-A.x, -P.x, 8.4); cut(-A.z, -P.z, 7.2);
    if (P.z > 7.4) { const u = (7.4 - A.z) / (P.z - A.z); if (Math.abs(A.x + (P.x - A.x) * u) > 5.6) t = Math.min(t, u); else if (Math.abs(P.x) > 5.6) t = Math.min(t, (5.6 - Math.sign(P.x) * A.x) / Math.abs(P.x - A.x)); } return clamp(t, 0.2, 1);
  }
  update(dt) {
    this.ahead?.(dt); this.t0 += dt; const P = this.p, A = this.a, cam = this.cam, up = (this.top ||= new THREE.Vector3()).set(0, 1, 0); let fov;
    if (this.hand) fov = this.hand(dt, P, A, up);
    else if (this.path) {
      const f = this.path; f.t += dt; const K = f.keys, n = K.length; let i = 0; while (i < n - 2 && f.t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], k = clamp((f.t - a[0]) / (b[0] - a[0]), 0, 1), cr = (j, c) => { const p0 = K[Math.max(0, i - 1)][j][c], p1 = a[j][c], p2 = b[j][c], p3 = K[Math.min(n - 1, i + 2)][j][c], t0 = K[Math.max(0, i - 1)][0], t1 = a[0], t2 = b[0], t3 = K[Math.min(n - 1, i + 2)][0], h = t2 - t1, m1 = t2 > t0 ? (p2 - p0) / (t2 - t0) * h : 0, m2 = t3 > t1 ? (p3 - p1) / (t3 - t1) * h : 0, u = k, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2 + (u3 - u2) * m2; };
      P.set(cr(1, 0), cr(1, 1), cr(1, 2)); A.set(cr(2, 0), cr(2, 1), cr(2, 2)); fov = mix(a[3] ?? 40, b[3] ?? 40, k);
      if (f.view) { const w = f.keys[n - 1][0] - f.last; if (f.t > w) { const e = smoother(clamp((f.t - w) / f.last, 0, 1)), v = this.solve(f.view), p = new THREE.Vector3(), q = new THREE.Vector3(); this.put(v, 0, 0, 1, p, q); P.lerp(p, e); A.lerp(q, e); fov = mix(fov, v.fov, e); if (e >= 1) { this.path = null; this.run = null; this.view = f.view; this.v = v; this.yaw = this.pitch = this.tyaw = this.tpitch = 0; } } } else if (f.t >= K[n - 1][0]) this.path = null;
    } else {
      const to = this.view && this.solve(this.view);
      if (to) {   // run: what the camera follows. It hangs a little behind a view that moves, from the start of a glide on, so that nothing jerks where the glide ends
        const q = this.run ||= { v: this.t < 1 ? { ...to, at: to.at.clone() } : { ...this.v, at: this.v.at.clone() }, to }, g = q.to, w = q.v; for (const k of ['x', 'y', 'z']) w.at[k] = after(w.at[k], g.at[k], to.at[k], 6, dt); for (const k of ['az', 'el', 'd', 'fov', 'x', 'y']) w[k] = after(w[k], g[k], to[k], 6, dt); q.to = to; const v = this.v;
        if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.sec); const e = smoother(this.t), a = this.from; v.at.lerpVectors(a.at, w.at, e); let da = w.az - a.az; da -= Math.round(da / 360) * 360; v.az = a.az + da * e; v.el = mix(a.el, w.el, e); v.d = Math.exp(mix(Math.log(a.d), Math.log(w.d), e)); v.fov = mix(a.fov, w.fov, e); v.x = mix(a.x, w.x, e); v.y = mix(a.y, w.y, e); }
        else { v.at.copy(w.at); for (const k of ['az', 'el', 'd', 'fov', 'x', 'y']) v[k] = w[k]; }
      }
      const s = 1 - Math.exp(-dt * 9); this.yaw += (this.tyaw - this.yaw) * s; this.pitch += (this.tpitch - this.pitch) * s;
      const w = this.sway, y = Math.sin(this.t0 * 0.31) * 0.35 * w, p = Math.sin(this.t0 * 0.23 + 1) * 0.25 * w; this.put(this.v, this.yaw + y, this.pitch + p, this.zoom, P, A); fov = this.v.fov;
    }
    if (this.indoors && !this.path && !this.hand) { this.wall += (this.room(A, P) - this.wall) * (1 - Math.exp(-dt * 8)); if (this.wall < 0.999) P.lerpVectors(A, P, this.wall); } else this.wall = 1;
    if (this.shake > 0.001) { const k = this.shake * 0.05, t = this.t0 * 47; P.x += Math.sin(t) * k; P.y += Math.sin(t * 1.31 + 2) * k; A.x += Math.sin(t * 0.9 + 1) * k; this.shake *= Math.exp(-dt * 6); }
    this.dist = P.distanceTo(A); this.here = (this.here || new THREE.Vector3()).copy(P); this.aim = (this.aim || new THREE.Vector3()).copy(A);
    cam.up.copy(up).transformDirection(this.M); cam.position.copy(P).applyMatrix4(this.M); cam.lookAt(this.look3 = (this.look3 || new THREE.Vector3()).copy(A).applyMatrix4(this.M)); if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
}
