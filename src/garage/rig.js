// The camera in the garage. A view says what must be seen: { at: [x, y, z], w, h: metres that have to fit around it, az, el: degrees round
// (0: from the door looking in, 90: from +x) and up, fov }. go() glides there; the player may look round a little by dragging.
// The free part of the screen (what captions and controls leave over) is what the view is fitted into.
import * as THREE from 'three';

const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
export const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);
export class Rig {
  constructor(camera, M) {   // M: the frame everything is written in (stage.js)
    this.cam = camera; this.M = M; this.low = 0.35;   /* low: how close the camera may come to the floor */ this.v = { at: new THREE.Vector3(0, 2, 0), az: 0, el: 8, d: 12, fov: 38, x: 0, y: 0 }; this.from = null; this.view = null; this.t = 1; this.sec = 1; this.t0 = 0;
    this.yaw = this.pitch = 0; this.tyaw = this.tpitch = 0; this.zoom = 1; this.limit = [38, 9, 34]; this.free = [0, 0, 0, 0]; this.aspect = 1.6; this.shake = 0; this.p = new THREE.Vector3(); this.a = new THREE.Vector3(); this.path = null; this.sway = 1; this.indoors = false; this.wall = 1;
  }
  // [left, right, top, bottom]: the share of the screen that cards cover on each side
  inset(l, r, t, b) { this.free = [l, r, t, b]; }
  solve(q) {   // a view → numbers to stand by
    const fov = q.fov ?? 38, [l, r, t, b] = this.free, fw = Math.max(0.3, 1 - l - r), fh = Math.max(0.3, 1 - t - b), T = Math.tan(fov * D / 2), d = Math.max((q.h ?? 3) / 2 / (T * fh), (q.w ?? 4) / 2 / (T * this.aspect * fw), q.min ?? 0);
    return { at: new THREE.Vector3(...q.at), az: q.az ?? 0, el: q.el ?? 8, d, fov, x: (l - r) / 2, y: (b - t) / 2 };
  }
  go(q, sec = 1.8) { this.view = q; this.path = null; if (sec <= 0) { this.v = this.solve(q); this.t = 1; return; } this.from = { ...this.v, at: this.v.at.clone() }; this.t = 0; this.sec = sec; this.tyaw = this.tpitch = 0; }
  // A film shot through places: [[t, [camera], [looks at], fov], …] in the garage's frame. Ends in the view given.
  film(keys, view, last = 2) { this.path = { keys, t: 0, view, last }; this.t = 1; }
  // Somebody else moves the camera: fn(dt, P, A, up) sets where it stands, what it looks at and what is up (garage's frame) and returns the lens. null: the rig takes over from where it is.
  lead(fn) { if (!fn && this.hand && this.here) { const P = this.here, A = this.aim, x = P.x - A.x, y = P.y - A.y, z = P.z - A.z, d = Math.hypot(x, y, z) || 1; this.v = { at: A.clone(), az: Math.atan2(x, z) / D, el: Math.asin(y / d) / D, d, fov: this.cam.fov, x: 0, y: 0 }; this.t = 1; this.yaw = this.pitch = this.tyaw = this.tpitch = 0; } this.hand = fn; this.path = null; }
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
    this.t0 += dt; const P = this.p, A = this.a, cam = this.cam, up = (this.top ||= new THREE.Vector3()).set(0, 1, 0); let fov;
    if (this.hand) fov = this.hand(dt, P, A, up);
    else if (this.path) {
      const f = this.path; f.t += dt; const K = f.keys, n = K.length; let i = 0; while (i < n - 2 && f.t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], k = clamp((f.t - a[0]) / (b[0] - a[0]), 0, 1), cr = (j, c) => { const p0 = K[Math.max(0, i - 1)][j][c], p1 = a[j][c], p2 = b[j][c], p3 = K[Math.min(n - 1, i + 2)][j][c], t0 = K[Math.max(0, i - 1)][0], t1 = a[0], t2 = b[0], t3 = K[Math.min(n - 1, i + 2)][0], h = t2 - t1, m1 = t2 > t0 ? (p2 - p0) / (t2 - t0) * h : 0, m2 = t3 > t1 ? (p3 - p1) / (t3 - t1) * h : 0, u = k, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2 + (u3 - u2) * m2; };
      P.set(cr(1, 0), cr(1, 1), cr(1, 2)); A.set(cr(2, 0), cr(2, 1), cr(2, 2)); fov = mix(a[3] ?? 40, b[3] ?? 40, k);
      if (f.view) { const w = f.keys[n - 1][0] - f.last; if (f.t > w) { const e = smoother(clamp((f.t - w) / f.last, 0, 1)), v = this.solve(f.view), p = new THREE.Vector3(), q = new THREE.Vector3(); this.put(v, 0, 0, 1, p, q); P.lerp(p, e); A.lerp(q, e); fov = mix(fov, v.fov, e); if (e >= 1) { this.path = null; this.view = f.view; this.v = v; this.yaw = this.pitch = this.tyaw = this.tpitch = 0; } } } else if (f.t >= K[n - 1][0]) this.path = null;
    } else {
      const to = this.view && this.solve(this.view);
      if (to) { if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.sec); const e = smoother(this.t), a = this.from, v = this.v; v.at.lerpVectors(a.at, to.at, e); let da = to.az - a.az; da -= Math.round(da / 360) * 360; v.az = a.az + da * e; v.el = mix(a.el, to.el, e); v.d = Math.exp(mix(Math.log(a.d), Math.log(to.d), e)); v.fov = mix(a.fov, to.fov, e); v.x = mix(a.x, to.x, e); v.y = mix(a.y, to.y, e); } else { const s = 1 - Math.exp(-dt * 6), v = this.v; v.at.lerp(to.at, s); v.az += (to.az - v.az) * s; v.el += (to.el - v.el) * s; v.d += (to.d - v.d) * s; v.fov += (to.fov - v.fov) * s; v.x += (to.x - v.x) * s; v.y += (to.y - v.y) * s; } }
      const s = 1 - Math.exp(-dt * 9); this.yaw += (this.tyaw - this.yaw) * s; this.pitch += (this.tpitch - this.pitch) * s;
      const w = this.sway, y = Math.sin(this.t0 * 0.31) * 0.35 * w, p = Math.sin(this.t0 * 0.23 + 1) * 0.25 * w; this.put(this.v, this.yaw + y, this.pitch + p, this.zoom, P, A); fov = this.v.fov;
    }
    if (this.indoors && !this.path && !this.hand) { this.wall += (this.room(A, P) - this.wall) * (1 - Math.exp(-dt * 8)); if (this.wall < 0.999) P.lerpVectors(A, P, this.wall); } else this.wall = 1;
    if (this.shake > 0.001) { const k = this.shake * 0.05, t = this.t0 * 47; P.x += Math.sin(t) * k; P.y += Math.sin(t * 1.31 + 2) * k; A.x += Math.sin(t * 0.9 + 1) * k; this.shake *= Math.exp(-dt * 6); }
    this.dist = P.distanceTo(A); this.here = (this.here || new THREE.Vector3()).copy(P); this.aim = (this.aim || new THREE.Vector3()).copy(A);
    cam.up.copy(up).transformDirection(this.M); cam.position.copy(P).applyMatrix4(this.M); cam.lookAt(this.look3 = (this.look3 || new THREE.Vector3()).copy(A).applyMatrix4(this.M)); if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
}
