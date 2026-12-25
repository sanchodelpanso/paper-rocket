// The clouds of the painted look: where they stand, how each one is built, how it lives, and how it is drawn.
//   heap()        one cumulus: a flat base and towers, as a pile of balls (puffs)
//   volume.js     turns the puffs near the camera into a solid volume, with the light inside it
//   cloudPass.js  walks through that volume, a ray for every pixel
//   wake.js       the holes that planes and rockets tear
//   standing.js   (in view/) clouds that a flight has put in a place of its own, such as thunderheads
// Up to 1500 clouds stand around the whole planet. They drift with the wind, and each rises, stands and melts in CLOUD_T
// seconds while buds swell out of its sides. The same clouds, stamped on a latitude/longitude map, throw the shadows on the land
// (cloudSun in glsl.js) and are painted on a shell for the view from high up.
import { bendShare } from '../view/bend.js';
import * as THREE from 'three';
import { R, geoOfDir } from '../sim/planet.js';
import { rng } from '../view/toy.js';
import { PAINT, INFO_OUT, CLOUD_T, paintUniforms, frame } from './glsl.js';
import { Wake } from './wake.js';
import { Volume, H0, H1, KNEE } from './volume.js';
import { CloudPass } from './cloudPass.js';
import { air } from './palette.js';
import { standing } from '../view/standing.js';

const COUNT = 750, WIND = 8, REACH = 4800, CLOUD_TOP = 285;   // rarer clouds around the planet; their drift (m/s); 3D reach (m); max top of ordinary clouds (well below jet cruise 340–610 m)

// Puffs of one cloud in a flat local frame (x, z on the ground, y up from the base): [x, y, z, radius, bud]. Wide low puffs make the
// base (cut off flat in volume.js). On it stands a range of towers: the highest somewhere off the middle, the others lower the farther
// they are from it. A tower narrows on its way up and ends in a round head covered with smaller heads, like a cauliflower. Buds
// come and go on its sides, and a few loose shreds hang about the foot.
function heap(r, W, H) {
  const out = [], put = (x, y, z, q, bud = 0) => out.push([x, y, z, q, bud]);
  const long = 0.50 + r() * 0.30, turn = r() * 6.28, ct = Math.cos(turn), st = Math.sin(turn), spin = (x, z) => [x * ct - z * st, x * st + z * ct], n = W < 110 ? 7 : 12;
  for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt((i + r()) / n), [x, z] = spin(Math.cos(a) * d * W, Math.sin(a) * d * W * long), q = Math.max(26, W * (0.24 + 0.12 * r()) * (1.25 - 0.60 * d)); put(x, q * 0.22, z, q); }
  const peak = (r() - 0.5) * 0.7, towers = W < 110 ? 2 : 3 + Math.floor(r() * 3.5);
  for (let k = 0; k < towers; k++) {
    const u = k ? peak + (k & 1 ? 1 : -1) * (0.26 + 0.24 * (k >> 1) + 0.22 * r()) : peak, off = Math.abs(u - peak), top = H * (k ? Math.max(0.24, (1 - 0.90 * off) * (0.62 + 0.36 * r())) : 1), Q = Math.max(30, W * (k ? 0.21 + 0.09 * r() : 0.33) * (0.85 + 0.25 * Math.min(1, top / H))), [x0, z0] = spin(u * W * 0.72, (r() - 0.5) * W * long * (k ? 0.9 : 0.2));
    let y = Q * 0.4, x = x0, z = z0; const lean = (r() - 0.5) * 0.25;
    for (let m = 0; m < 9 && y < top - Q * 0.7; m++) {
      const f = y / top, q = Q * (1.16 - 0.44 * f) * (0.88 + 0.24 * r()); put(x, y, z, q);
      for (let i = 0; i < 3; i++) { const b = r() * 6.28, s = Math.max(23, q * (0.44 + 0.24 * r())); put(x + Math.cos(b) * q * 0.80, y + (r() - 0.35) * q * 0.6, z + Math.sin(b) * q * 0.80, s, i === 2 ? 1 : 0); }
      y += q * 0.68; x += (r() - 0.5 + lean) * q * 0.42; z += (r() - 0.5) * q * 0.36;
    }
    const q = Q * 0.80, heads = Q > 45 ? 7 : 4; put(x, Math.max(top - q, q * 0.5), z, q);
    for (let i = 0; i < heads; i++) { const e = 1.45 * Math.sqrt((i + 0.3) / heads), b = i * 2.4 + r(), s = Math.max(22, q * (0.40 + 0.20 * r())); put(x + Math.sin(e) * Math.cos(b) * q * 0.82, Math.max(top - q, q * 0.5) + Math.cos(e) * q * 0.82, z + Math.sin(e) * Math.sin(b) * q * 0.82, s, i === heads - 1 ? 1 : 0); }
  }
  for (let i = 0, m = Math.floor(r() * 2); i < m; i++) { const [x, z] = spin((r() < 0.5 ? -1 : 1) * W * (0.95 + 0.25 * r()), (r() - 0.5) * W * 0.75); put(x, 12 + r() * W * 0.25, z, 24 + 6 * r()); }
  return out;
}

// The shell seen from high up and from space: the exact same real clouds from uCloudMap (never fake orbital textures that vanish on approach).
const SHELL_VERT = /* glsl */`varying vec3 vN; void main() { vec3 transformed = position; vN = position;
  #include <project_vertex>
  }`;
const SHELL_FRAG = /* glsl */`${INFO_OUT}
  varying vec3 vN;
  #include <common>
  ${PAINT}
  uniform vec3 uCloudLit, uCloudMid, uCloudShade; uniform float uShell;
  float cover(vec3 d, float k) {
    vec3 s = cloudSpin(d);
    vec2 cm = textureLod(uCloudMap, llUv(s), 0.0).rg, cl = cloudLife(cm.g);
    float m = cm.r * sqrt(cl.x) * cl.y;
    if (m < 0.01) return 0.0;
    float g = aFbm(s * 70.0 + 9.0) - 0.5;
    return m + g * 0.20 * smoothstep(0.03, 0.35, m) * (0.45 + 0.55 * k);
  }
  void main() {
    vec3 up = normalize(vN), w = up * (RP + 185.0), d = normalize(w - uCam); if (dot(d, up) > -0.02) discard;
    float dist = length(w - uCam);
    float farOn = smoothstep(3800.0, 4850.0, dist) * smoothstep(550.0, 1050.0, uCamAlt);
    float on = max(uShell, farOn);
    if (on < 0.005) discard;
    float e = dot(up, uSun), px = length(fwidth(up)) * RP, k = 1.0 - smoothstep(30.0, 120.0, px); vec3 key, shade; dayLight(e, key, shade);
    float c = cover(up, k), soft = min(px / 700.0, 0.08);
    float a = 0.28 * smoothstep(0.16, 0.36 + soft, c) + 0.72 * smoothstep(0.30, 0.52 + soft, c); if (a < 0.01) discard;
    vec3 t = normalize(uSun - up * e + 1e-4); float toward = cover(normalize(up + t * 0.0085), k);
    float l = (c - toward) * 4.5 + 0.14 + (c - 0.5) * 0.42, litK = smoothstep(-0.14, 0.04, e);
    vec3 col = mix(uCloudShade * mix(shade * 1.6, key, 0.4 * litK), uCloudMid * mix(shade * 1.2, key, 0.8 * litK), smoothstep(0.02, 0.16, l)); col = mix(col, uCloudLit * key * 0.96, smoothstep(0.28, 0.44, l) * litK);
    float rim = 1.0 - clamp(dot(-d, up), 0.0, 1.0); a *= on * (1.0 - smoothstep(0.82, 0.96, rim)) * 0.96;
    gl_FragColor = vec4(mix(col, skyToneAt(up, d, 0.05) * mix(0.35, 1.0, litK), 0.35 * rim * rim), a); gInfo = vec4(0.5, 0.5, 0.0, a);
  }`;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = x => x - Math.floor(x);
const STAYS = [1, 1];   // the same for a cloud that is always there
const lifeOf = (phase, time) => { const f = wrap(phase + time / CLOUD_T); return [smooth(0.02, 0.36, f), 1 - smooth(0.74, 0.98, f)]; };   // cloudLife in glsl.js

export class Clouds {
  constructor(renderer) {
    const r = rng(4242), list = [], X = new THREE.Vector3(), Z = new THREE.Vector3(), Y = new THREE.Vector3(), p = new THREE.Vector3(), foot = new THREE.Vector3(), taken = [], phases = [], puff = [];
    for (let i = 0; i < COUNT * 4 && list.length < COUNT; i++) {
      const y = 1 - 2 * r(), a = r() * 6.28318, s = Math.sqrt(1 - y * y); Y.set(Math.cos(a) * s, y, Math.sin(a) * s);
      const alone = r() < 0.65 || !taken.length; if (!alone) { const b = r() * 6.28, d = (380 + 280 * r()) / R; Y.copy(taken[taken.length - 1]); X.set(0.3, 0.2, 0.93).cross(Y).normalize(); Z.crossVectors(X, Y); Y.addScaledVector(X, Math.cos(b) * d).addScaledVector(Z, Math.sin(b) * d).normalize(); }   // occasional clusters with wide open sky between
      if (taken.some(t => t.dot(Y) > 1 - 0.5 * ((alone ? 860 : 420) / R) ** 2)) continue;   // sparse spacing
      const phase = alone ? r() : wrap(phases[phases.length - 1] + (r() - 0.5) * 0.06);
      taken.push(Y.clone()); phases.push(phase);
      const tall = alone ? r() : 0.30 * r(), W = (alone ? 95 : 65) + 75 * r() + 115 * tall * tall, H = Math.min(125, W * (0.52 + 0.36 * tall)), base = 112 + 30 * r();
      X.set(0.3, 0.2, 0.93).cross(Y).normalize(); Z.crossVectors(X, Y);
      const from = puff.length, puffs = heap(r, W, H), top = Math.max(...puffs.map(q => q[1] + q[3])), low = Math.min(1, (CLOUD_TOP - base) / top);   // capped low so the jet climbs above all ordinary clouds effortlessly
      foot.copy(Y).multiplyScalar(R + base + top * low * 0.30);
      for (const [x, h, z, q, bud] of puffs) {
        p.copy(Y).multiplyScalar(R + base).addScaledVector(X, x).addScaledVector(Z, z).normalize(); const d = p.clone(); p.multiplyScalar(R + base + h * low);   // the base follows the curve of the Earth
        const s = r(); puff.push({ d, h: h * low, r: q * low, bud, own: wrap(s * 5.3), beat: 15 + 19 * wrap(s * 13.7), at: wrap(s * 7.1), out: p.clone().sub(foot).normalize(), p });
      }
      list.push({ c: Y.clone().multiplyScalar(R + base), base, from, n: puffs.length, W, r: Math.max(W * 1.35, top * low * 1.1), phase });
    }
    this.list = list; this.puff = puff; this.now = { x: 0, y: 0, z: 0, h: 0, r: 0 }; this.fixed = []; this.top = 0; this.gloom = new THREE.Vector4(); this.held = 0; this.seen = standing.n; this.turned = 0;
    this.volume = new Volume(renderer, this); this.pass = new CloudPass(); this.pass.use(this.volume.u); this.wake = new Wake(this);
    const U = { ...paintUniforms, uCloudLit: air.uCloudLit, uCloudMid: air.uCloudMid, uCloudShade: air.uCloudShade }; this.uShell = { value: 0 }; this.fade = 1;
    this.shell = new THREE.Mesh(new THREE.IcosahedronGeometry(R + 185, 48), new THREE.ShaderMaterial({ uniforms: { ...U, uShell: this.uShell }, vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, transparent: true, depthWrite: false }));
    this.shell.frustumCulled = false; this.shell.renderOrder = -50;
    this.q = new THREE.Quaternion(); this.inv = new THREE.Quaternion(); this.cam = new THREE.Vector3(); this.toSun = new THREE.Vector3(); this.v = new THREE.Vector3(); this.axis = new THREE.Vector3(1, 0, 0);
    frame.uCloudMap.value = this.map();
  }

  // Where cumulus stands, seen from above: 2048 × 1024, latitude and longitude. r: how thick, g: the phase of the cloud's life (padded 1–2 px past r=0 so LinearFilter never smears phase against 0).
  map() {
    const W = 2048, H = 1024, acc = new Float32Array(W * H), pAcc = new Float32Array(W * H), out = new Uint8Array(W * H * 2), m = Math.PI * R / H;
    for (const c of this.list) for (let i = c.from; i < c.from + c.n; i++) {
      const P = this.puff[i], [lat, lon] = geoOfDir(P.d.x, P.d.y, P.d.z), x = (lon / 360 + 0.5) * W, y = (lat / 180 + 0.5) * H, sx = Math.max(0.06, Math.cos(lat * Math.PI / 180)), q = P.r / m * 0.96;
      const rad = q * 1.65 + 2;
      for (let j = Math.floor(y - rad); j <= y + rad; j++) for (let k = Math.floor(x - rad / sx); k <= x + rad / sx; k++) {
        if (j < 0 || j >= H) continue; const d = Math.hypot((k + 0.5 - x) * sx, j + 0.5 - y) / q;
        if (d > 1.65) continue;
        const o = j * W + ((k % W) + W) % W, v = d < 1.12 ? 1 - smooth(0.30, 1.12, d) : 0, pv = 1 - smooth(0.30, 1.65, d);
        if (v > acc[o]) { acc[o] = v; out[2 * o] = v * 255; }
        if (pv > pAcc[o]) { pAcc[o] = pv; out[2 * o + 1] = c.phase * 255; }
      }
    }
    const t = new THREE.DataTexture(out, W, H, THREE.RGFormat); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }

  // Puff i of cloud c right now, in this.now: place (clouds' frame), height and radius. g: how far the cloud has grown, left: how much of it is left.
  // The whole cloud rises from its base and later melts, each puff in its own time; the big ones breathe, buds swell out of the
  // body, roll up and outward, and sink back in.
  move(c, i, g, left, time) {
    const P = (c.puff || this.puff)[i], o = this.now, stay = smooth(0, 0.55, left - P.own * 0.45), f = wrap(time / P.beat + P.at); let r = P.r * (0.25 + 0.75 * g) * stay * smooth(0, 0.10, g), h = c.base + P.h * (0.15 + 0.85 * g), side = 0, up = 0;
    if (P.flat) { /* an anvil lies still */ } else if (P.bud) { side = (f - 0.40) * 0.70 * r; up = (f - 0.35) * 0.65 * r; r *= 1.12 * smooth(0, 0.35, f) * (1 - smooth(0.70, 1, f)); }
    else { const s = Math.sin(f * 6.2832); side = s * r * 0.06; up = Math.cos(f * 6.2832) * r * 0.06; r *= 1 + 0.06 * s; }
    r -= 1.5 * Math.max(0, 23 - r);   // what gets too small goes quickly, or specks would hang about
    const L = R + h + up; o.x = P.d.x * L + P.out.x * side; o.y = P.d.y * L + P.out.y * side; o.z = P.d.z * L + P.out.z * side; o.h = h + up; o.r = r; return r;
  }

  // For volume.js: the puffs and holes that reach into one of its boxes, written into the set S. Returns how many.
  fill(b, l, S, volume) {
    const A = S.at.array, M = S.how.array, half = 128 * l.g, time = this.time, t = this.v, o = this.now, room = l.max - 60; let n = 0;
    const put = (x, y, h, r, k, base, hole) => { A[4 * n] = x; A[4 * n + 1] = y; A[4 * n + 2] = h; A[4 * n + 3] = r; M[3 * n] = k; M[3 * n + 1] = base; M[3 * n + 2] = hole; n++; };
    const ax = b.box[l.k].x, ay = b.box[l.k].y, near = (x, y, r) => Math.abs(x - ax) < half + r && Math.abs(y - ay) < half + r;
    for (const c of this.all()) {
      if (c.off || c.c.dot(b.A) < 0) continue; const [cx, cy] = volume.toMap(b, c.c); if (!near(cx, cy, c.r * 1.6 + l.out)) continue;
      const [g, left] = c.puff ? STAYS : lifeOf(c.phase, time); if (g <= 0 || left <= 0) continue;
      for (let i = c.from; i < c.from + c.n && n < room; i++) {
        const r = this.move(c, i, g, left, time); if (r < l.g * 0.35) continue; const [x, y] = volume.toMap(b, t.set(o.x, o.y, o.z)), k = (1 + t.dot(b.A) / t.length()) / 2;
        if (near(x, y, (r + l.out) / k)) put(x, y, o.h, r, k, c.puff?.[i].flat || c.base, 0);
      }
    }
    for (const h of this.wake.holes) { const r = this.wake.radius(h); if (r < 2 || n >= l.max) continue; const [x, y] = volume.toMap(b, h.p); if (near(x, y, r + 30)) put(x, y, h.p.length() - R, r, (1 + h.p.dot(b.A) / h.p.length()) / 2, 0, 1); }
    for (const [at, k] of [[S.at, 4], [S.how, 3]]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * k); at.needsUpdate = true; }
    return n;
  }

  // How deep inside a cloud a place is (in the clouds' own frame): 0 outside … 1 well inside.
  density(p, time) {
    let best = 0; const o = this.now, h = p.length() - R; if (h < H0 || h > H1) return 0;
    for (const c of this.all()) {
      if (c.off || h < c.base || c.c.distanceToSquared(p) > (c.puff ? c.r * c.r + 5e5 : c.r * c.r)) continue; const [g, left] = c.puff ? STAYS : lifeOf(c.phase, time); if (g < 0.1 || left < 0.15) continue;
      for (let i = c.from; i < c.from + c.n; i++) { const F = c.puff?.[i].flat; if (F > 0 ? h < F : F < 0 && h > -F) continue; const r = this.move(c, i, g, left, time); if (r > 8) best = Math.max(best, Math.min(1, (r - 8 - Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z)) / 18)); }
    }
    return Math.max(best, 0);
  }

  // The same for a place in the world (the movie camera asks, so that it does not stand in a cloud).
  thick(p) { return this.fade ? this.density(this.v.copy(p).applyQuaternion(this.q), this.time) : 0; }

  // Clouds that a flight has put somewhere (view/standing.js), brought into the clouds' own frame. While there are any the wind holds its breath, or they would creep
  // along with the others; and those of the others that would hide the way between them are left out.
  all() { return this.fixed.length ? [...this.fixed, ...this.list] : this.list; }
  stay(a) {
    if (this.seen === standing.n && (!this.fixed.length || Math.abs(a - this.turned) < 1e-7)) return; this.seen = standing.n; this.turned = a; this.top = standing.clouds.reduce((h, c) => c.puff.reduce((t, P) => Math.max(t, c.base + P.h + P.r), h), 0); const to = v => v.clone().applyQuaternion(this.q);
    this.fixed = standing.clouds.map(c => ({ ...c, c: to(c.c), puff: c.puff.map(P => ({ ...P, d: to(P.d), out: to(P.out) })) }));
    const G = this.gloom, m = this.v; m.set(0, 0, 0); for (const c of this.fixed) m.addScaledVector(c.c, 1 / this.fixed.length); G.set(m.x, m.y, m.z, 0); for (const c of this.fixed) G.w = Math.max(G.w, m.distanceTo(c.c) + c.r);   // the whole storm: only there clouds are dark
    const free = standing.free.map(f => ({ c: to(f.c), r: f.r })); for (const c of this.list) c.off = free.some(f => f.c.distanceToSquared(c.c) < (f.r + c.r) ** 2);
  }

  // Before each frame. flyer: { at: world position, size } of the plane or rocket, or null.
  update(camera, time, dt = 0, flyer = null) {
    // cloudSpin() in the shaders takes a place on the Earth into the clouds' own frame; so does q.
    if (standing.clouds.length) this.held += dt * WIND; const a = (time * WIND - this.held) / R; frame.uCloudSpin.value.set(Math.cos(a), Math.sin(a)); this.q.setFromAxisAngle(this.axis, a); this.inv.copy(this.q).invert(); this.time = time; this.stay(a);
    const hasStanding = standing.clouds.length > 0;
    frame.uStorm.value = hasStanding ? standing.storm : 0;
    frame.uBoltFlash.value = hasStanding ? standing.boltFlash : 0;
    const M = this.pass.march.uniforms; M.uDark.value = standing.dark; M.uGloom.value.copy(this.gloom); M.uTop.value = Math.min(H1, Math.max(KNEE + 35, this.top + 30)); M.uTall.value = Math.max(540, (this.top - H0) * 0.85); standing.flash.forEach((f, i) => { const t = this.v.set(f.x, f.y, f.z).applyQuaternion(this.q); M.uFlash.value[i].set(t.x, t.y, t.z, f.w); });
    const alt = camera.position.length() - R, cam = this.cam.copy(camera.position).applyQuaternion(this.q);
    this.fade = 1 - smooth(1600, 2600, alt); this.uShell.value = smooth(1400, 2400, alt); this.shell.visible = alt > 550; this.alt = alt; this.cut = false;
    if (!this.fade) return;
    this.wake.step(flyer, time, dt, this.q);
    // The light comes from the sun; at night from where the Moon might stand, high up, or clouds would be lit from below.
    const up = this.v.copy(camera.position).normalize(), sun = frame.uSun.value, e = sun.dot(up), s = this.toSun.copy(sun); if (e < 0.03) s.lerp(up.multiplyScalar(1.2).addScaledVector(sun, -e), 1 - smooth(-0.14, 0.03, e)).normalize(); s.applyQuaternion(this.q);
    this.cut = this.volume.update(cam, s);
  }
  // Clouds in front of what rt holds, and the two together in to.
  draw(r, camera, rt) { this.pass.render(r, camera, rt, { fade: this.fade, toSun: this.toSun, time: this.time, reach: REACH, bend: bendShare(this.alt), cut: this.cut }); }
  join(r, rt, to) { this.pass.joinInto(r, rt, to); }
  free() { this.pass.free(); this.volume.dispose(); }   // the big pictures; made again when they are needed
  dispose() { this.free(); this.pass.dispose(); this.volume.noise.dispose(); this.shell.geometry.dispose(); this.shell.material.dispose(); frame.uCloudMap.value?.dispose(); }
}
