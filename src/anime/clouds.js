// The clouds of the painted look: where they stand, how each one is built, how it lives, and how it is drawn.
//   heap()        one cumulus: a flat base and towers, as a pile of balls (puffs)
//   volume.js     turns the puffs near the camera into a solid volume, with the light inside it
//   cloudPass.js  walks through that volume, a ray for every pixel
//   wake.js       the holes that planes and rockets tear
// About a thousand clouds stand around the whole planet. They drift with the wind, and each rises, stands and melts in CLOUD_T
// seconds while buds swell out of its sides. The same clouds, stamped on a latitude/longitude map, throw the shadows on the land
// (cloudSun in glsl.js) and are painted on a shell for the view from high up.
import * as THREE from 'three';
import { R, geoOfDir } from '../sim/planet.js';
import { rng } from '../view/toy.js';
import { PAINT, INFO_OUT, CLOUD_T, paintUniforms, frame } from './glsl.js';
import { Wake } from './wake.js';
import { Volume, H0, H1 } from './volume.js';
import { CloudPass } from './cloudPass.js';
import { air } from './palette.js';

const COUNT = 1150, WIND = 8, REACH = 4100;   // clouds around the planet; their drift (m/s); how far they are drawn (m)

// Puffs of one cloud in a flat local frame (x, z on the ground, y up from the base): [x, y, z, radius, bud]. Wide low puffs make the
// base (cut off flat in volume.js); towers stand on it, each a stack that narrows upward, with buds that come and go on its sides.
function heap(r, W, H) {
  const out = [], put = (x, y, z, q, bud = 0) => out.push([x, y, z, q, bud]);
  const lobes = 2 + Math.floor(r() * 4), long = 0.55 + r() * 0.35, turn = r() * 6.28, ct = Math.cos(turn), st = Math.sin(turn);
  const spin = (x, z) => [x * ct - z * st, x * st + z * ct];
  for (let i = 0; i < 13; i++) { const a = r() * 6.28, d = Math.sqrt((i + r()) / 13); const [x, z] = spin(Math.cos(a) * d * W, Math.sin(a) * d * W * long), q = Math.max(25, W * (0.26 + 0.12 * r()) * (1.25 - 0.60 * d)); put(x, q * 0.30, z, q); }
  for (let k = 0; k < lobes; k++) {
    const a = r() * 6.28, d = k ? 0.25 + 0.45 * r() : 0.10 * r(), top = H * (k ? 0.30 + 0.45 * r() : 1), [x0, z0] = spin(Math.cos(a) * d * W, Math.sin(a) * d * W * long);
    let y = W * 0.16, q = W * (k ? 0.25 + 0.09 * r() : 0.37), n = 0;
    while (y < top && n++ < 14) {
      const [x, z] = spin((r() - 0.5) * q * 0.7, (r() - 0.5) * q * 0.5); put(x0 + x, y, z0 + z, q);
      for (let m = 0; m < 3; m++) { const b = r() * 6.28, s = Math.max(20, q * (0.46 + 0.24 * r())); put(x0 + x + Math.cos(b) * q * 0.76, y + (r() - 0.25) * q * 0.55, z0 + z + Math.sin(b) * q * 0.76, s, m ? 1 : 0); }
      y += q * 0.50; q *= 0.80 + 0.14 * r(); if (q < Math.max(W * 0.11, 22)) break;
    }
  }
  return out;
}

// The shell seen from high up and from space: the same map with brushed, ragged edges, lit like the heaps.
const SHELL_VERT = /* glsl */`varying vec3 vN; void main() { vec3 transformed = position; vN = position;
  #include <project_vertex>
  }`;
const SHELL_FRAG = /* glsl */`${INFO_OUT}
  varying vec3 vN;
  #include <common>
  ${PAINT}
  uniform vec3 uCloudLit, uCloudMid, uCloudShade; uniform float uShell, uHigh;
  float cover(vec3 d, float k) {
    // Close to, only the heaps you just left (it grows out of their middles, or flat grey patches would lie on the sea); from space, long banks and swirls drawn out by the wind.
    vec3 s = cloudSpin(d), bend = vec3(aNoise(s * 2.6), aNoise(s * 2.6 + 7.0), aNoise(s * 2.6 + 13.0)) - 0.5; vec2 cm = textureLod(uCloudMap, llUv(s), 0.0).rg, cl = cloudLife(cm.g); float m = cm.r * sqrt(cl.x) * cl.y, g = aFbm(s * 40.0 + bend * 9.0 + 9.0);
    vec3 q = s * 3.6 + bend * 3.4 + vec3(0.0, uTime * 0.004, uTime * 0.003); float bank = smoothstep(0.46, 0.64, aFbm(q + 2.0)), f = aFbm(vec3(q.x, q.y * 2.4, q.z) * 4.2);
    return mix(m * 0.9, bank * 0.62 + m * 0.16, uHigh) + (f - 0.5) * mix(0.62, 0.75, uHigh) + (g - 0.5) * 0.34 * k;
  }
  void main() {
    vec3 up = normalize(vN), w = up * (RP + 260.0), d = normalize(w - uCam); if (dot(d, up) > -0.02) discard;
    float e = dot(up, uSun), px = length(fwidth(up)) * RP, k = 1.0 - smoothstep(30.0, 120.0, px); vec3 key, shade; dayLight(e, key, shade);
    float c = cover(up, k) - 0.40 * (1.0 - uShell), a = 0.32 * smoothstep(0.33, 0.40, c) + 0.68 * smoothstep(0.46, 0.51 + min(px / 900.0, 0.06), c); if (a < 0.01) discard;
    vec3 t = normalize(uSun - up * e + 1e-4); float toward = cover(normalize(up + t * 0.010), k);
    float l = (c - toward) * 2.6 + 0.35 + (c - 0.5) * 0.9;
    vec3 col = mix(uCloudShade * mix(shade * 1.6, key, 0.4), uCloudMid * mix(shade, key, 0.8), smoothstep(0.02, 0.12, l)); col = mix(col, uCloudLit * key * 0.955, smoothstep(0.30, 0.40, l));
    float rim = 1.0 - clamp(dot(-d, up), 0.0, 1.0); a *= smoothstep(0.0, 0.35, uShell) * (1.0 - smoothstep(0.80, 0.94, rim)) * 0.96;
    gl_FragColor = vec4(mix(col, skyTone(d, 0.05), 0.35 * rim * rim), a); gInfo = vec4(0.5, 0.5, 0.0, a);
  }`;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = x => x - Math.floor(x);
const lifeOf = (phase, time) => { const f = wrap(phase + time / CLOUD_T); return [smooth(0.02, 0.36, f), 1 - smooth(0.74, 0.98, f)]; };   // cloudLife in glsl.js

export class Clouds {
  constructor(renderer) {
    const r = rng(4242), list = [], X = new THREE.Vector3(), Z = new THREE.Vector3(), Y = new THREE.Vector3(), p = new THREE.Vector3(), foot = new THREE.Vector3(), taken = [], puff = [];
    for (let i = 0; i < COUNT * 3 && list.length < COUNT; i++) {
      const y = 1 - 2 * r(), a = r() * 6.28318, s = Math.sqrt(1 - y * y); Y.set(Math.cos(a) * s, y, Math.sin(a) * s);
      if (taken.some(t => t.dot(Y) > 0.9980)) continue;                 // at least ~380 m apart
      taken.push(Y.clone());
      const tall = r(), W = 88 + 115 * r() + 300 * tall * tall * tall, H = W * (0.50 + 0.75 * tall), base = 128 + 60 * r() + Math.min(45, W * 0.16), phase = r();
      X.set(0.3, 0.2, 0.93).cross(Y).normalize(); Z.crossVectors(X, Y);
      const from = puff.length, puffs = heap(r, W, H), top = Math.max(...puffs.map(q => q[1] + q[3])), low = Math.min(1, (H1 - 12 - base) / top);   // the tallest are pressed into the cloud layer
      foot.copy(Y).multiplyScalar(R + base + top * low * 0.30);
      for (const [x, h, z, q, bud] of puffs) {
        p.copy(Y).multiplyScalar(R + base).addScaledVector(X, x).addScaledVector(Z, z).normalize(); const d = p.clone(); p.multiplyScalar(R + base + h * low);   // the base follows the curve of the Earth
        const s = r(); puff.push({ d, h: h * low, r: q * Math.sqrt(low), bud, own: wrap(s * 5.3), beat: 15 + 19 * wrap(s * 13.7), at: wrap(s * 7.1), out: p.clone().sub(foot).normalize(), p });
      }
      list.push({ c: Y.clone().multiplyScalar(R + base), base, from, n: puffs.length, W, r: Math.max(W * 1.35, top * low * 1.1), phase });
    }
    this.list = list; this.puff = puff; this.now = { x: 0, y: 0, z: 0, h: 0, r: 0 };
    this.volume = new Volume(renderer, this); this.pass = new CloudPass(); this.pass.use(this.volume.u); this.wake = new Wake(this);
    const U = { ...paintUniforms, uCloudLit: air.uCloudLit, uCloudMid: air.uCloudMid, uCloudShade: air.uCloudShade }; this.uShell = { value: 0 }; this.uHigh = { value: 0 }; this.fade = 1;
    this.shell = new THREE.Mesh(new THREE.IcosahedronGeometry(R + 260, 48), new THREE.ShaderMaterial({ uniforms: { ...U, uShell: this.uShell, uHigh: this.uHigh }, vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, transparent: true, depthWrite: false }));
    this.shell.frustumCulled = false; this.shell.renderOrder = -50;
    this.q = new THREE.Quaternion(); this.inv = new THREE.Quaternion(); this.cam = new THREE.Vector3(); this.toSun = new THREE.Vector3(); this.v = new THREE.Vector3(); this.axis = new THREE.Vector3(1, 0, 0);
    frame.uCloudMap.value = this.map();
  }

  // Where cumulus stands, seen from above: 1024 × 512, latitude and longitude. r: how thick, g: the phase of the cloud's life.
  map() {
    const W = 1024, H = 512, acc = new Float32Array(W * H), out = new Uint8Array(W * H * 2), m = Math.PI * R / H;
    for (const c of this.list) for (let i = c.from; i < c.from + c.n; i++) {
      const P = this.puff[i], [lat, lon] = geoOfDir(P.d.x, P.d.y, P.d.z), x = (lon / 360 + 0.5) * W, y = (lat / 180 + 0.5) * H, sx = Math.max(0.06, Math.cos(lat * Math.PI / 180)), q = P.r / m * 1.15;
      for (let j = Math.floor(y - q * 1.25 - 2); j <= y + q * 1.25 + 2; j++) for (let k = Math.floor(x - (q * 1.25 + 2) / sx); k <= x + (q * 1.25 + 2) / sx; k++) {
        if (j < 0 || j >= H) continue; const d = Math.hypot((k + 0.5 - x) * sx, j + 0.5 - y) / q;
        const o = j * W + ((k % W) + W) % W, v = 1 - smooth(0.45, 1.25, d); if (v >= acc[o]) { acc[o] = v; out[2 * o] = v * 255; out[2 * o + 1] = c.phase * 255; }
      }
    }
    const t = new THREE.DataTexture(out, W, H, THREE.RGFormat); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }

  // Puff i of cloud c right now, in this.now: place (clouds' frame), height and radius. g: how far the cloud has grown, left: how much of it is left.
  // The whole cloud rises from its base and later melts, each puff in its own time; the big ones breathe, buds swell out of the
  // body, roll up and outward, and sink back in.
  move(c, i, g, left, time) {
    const P = this.puff[i], o = this.now, stay = smooth(0, 0.55, left - P.own * 0.45), f = wrap(time / P.beat + P.at); let r = P.r * (0.25 + 0.75 * g) * stay * smooth(0, 0.10, g), h = c.base + P.h * (0.15 + 0.85 * g), side = 0, up = 0;
    if (P.bud) { side = (f - 0.40) * 0.70 * r; up = (f - 0.35) * 0.65 * r; r *= 1.12 * smooth(0, 0.35, f) * (1 - smooth(0.70, 1, f)); }
    else { const s = Math.sin(f * 6.2832); side = s * r * 0.06; up = Math.cos(f * 6.2832) * r * 0.06; r *= 1 + 0.06 * s; }
    r -= 1.5 * Math.max(0, 23 - r);   // what gets too small goes quickly, or specks would hang about
    const L = R + h + up; o.x = P.d.x * L + P.out.x * side; o.y = P.d.y * L + P.out.y * side; o.z = P.d.z * L + P.out.z * side; o.h = h + up; o.r = r; return r;
  }

  // For volume.js: the puffs and holes that reach into one of its boxes, written into the set S. Returns how many.
  fill(b, l, S, volume) {
    const A = S.at.array, M = S.how.array, half = 128 * l.g, time = this.time, t = this.v, o = this.now, room = l.max - 60; let n = 0;
    const put = (x, y, h, r, k, base, hole) => { A[4 * n] = x; A[4 * n + 1] = y; A[4 * n + 2] = h; A[4 * n + 3] = r; M[3 * n] = k; M[3 * n + 1] = base; M[3 * n + 2] = hole; n++; };
    const ax = b.box[l.k].x, ay = b.box[l.k].y, near = (x, y, r) => Math.abs(x - ax) < half + r && Math.abs(y - ay) < half + r;
    for (const c of this.list) {
      if (c.c.dot(b.A) < 0) continue; const [cx, cy] = volume.toMap(b, c.c); if (!near(cx, cy, c.r * 1.6 + l.out)) continue;
      const [g, left] = lifeOf(c.phase, time); if (g <= 0 || left <= 0) continue;
      for (let i = c.from; i < c.from + c.n && n < room; i++) {
        const r = this.move(c, i, g, left, time); if (r < l.g * 0.35) continue; const [x, y] = volume.toMap(b, t.set(o.x, o.y, o.z)), k = (1 + t.dot(b.A) / t.length()) / 2;
        if (near(x, y, (r + l.out) / k)) put(x, y, o.h, r, k, c.base, 0);
      }
    }
    for (const h of this.wake.holes) { const r = this.wake.radius(h); if (r < 2 || n >= l.max) continue; const [x, y] = volume.toMap(b, h.p); if (near(x, y, r + 30)) put(x, y, h.p.length() - R, r, (1 + h.p.dot(b.A) / h.p.length()) / 2, 0, 1); }
    for (const [at, k] of [[S.at, 4], [S.how, 3]]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * k); at.needsUpdate = true; }
    return n;
  }

  // How deep inside a cloud a place is (in the clouds' own frame): 0 outside … 1 well inside.
  density(p, time) {
    let best = 0; const o = this.now, h = p.length() - R; if (h < H0 || h > H1) return 0;
    for (const c of this.list) {
      if (h < c.base || c.c.distanceToSquared(p) > c.r * c.r) continue; const [g, left] = lifeOf(c.phase, time); if (g < 0.1 || left < 0.15) continue;
      for (let i = c.from; i < c.from + c.n; i++) { const r = this.move(c, i, g, left, time); if (r > 8) best = Math.max(best, Math.min(1, (r - 8 - Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z)) / 18)); }
    }
    return Math.max(best, 0);
  }

  // The same for a place in the world (the movie camera asks, so that it does not stand in a cloud).
  thick(p) { return this.fade ? this.density(this.v.copy(p).applyQuaternion(this.q), this.time) : 0; }

  // Before each frame. flyer: { at: world position, size } of the plane or rocket, or null.
  update(camera, time, dt = 0, flyer = null) {
    // cloudSpin() in the shaders takes a place on the Earth into the clouds' own frame; so does q.
    const a = time * WIND / R; frame.uCloudSpin.value.set(Math.cos(a), Math.sin(a)); this.q.setFromAxisAngle(this.axis, a); this.inv.copy(this.q).invert(); this.time = time;
    const alt = camera.position.length() - R, cam = this.cam.copy(camera.position).applyQuaternion(this.q);
    this.fade = 1 - smooth(1700, 2900, alt); this.uShell.value = smooth(1500, 2700, alt); this.uHigh.value = smooth(2000, 5600, alt); this.shell.visible = this.uShell.value > 0; this.alt = alt; this.cut = false;
    if (!this.fade) return;
    this.wake.step(flyer, time, dt, this.q);
    // The light comes from the sun; at night from where the Moon might stand, high up, or clouds would be lit from below.
    const up = this.v.copy(camera.position).normalize(), sun = frame.uSun.value, e = sun.dot(up), s = this.toSun.copy(sun); if (e < 0.03) s.lerp(up.multiplyScalar(1.2).addScaledVector(sun, -e), 1 - smooth(-0.14, 0.03, e)).normalize(); s.applyQuaternion(this.q);
    this.cut = this.volume.update(cam, s);
  }
  // Clouds in front of what rt holds, and the two together in to.
  draw(r, camera, rt) { this.pass.render(r, camera, rt, { fade: this.fade, toSun: this.toSun, time: this.time, reach: REACH, bend: 1 - smooth(150, 900, this.alt), cut: this.cut }); }
  join(r, rt, to) { this.pass.joinInto(r, rt, to); }
  free() { this.pass.free(); this.volume.dispose(); }   // the big pictures; made again when they are needed
  dispose() { this.free(); this.pass.dispose(); this.volume.noise.dispose(); this.shell.geometry.dispose(); this.shell.material.dispose(); frame.uCloudMap.value?.dispose(); }
}
