// Clouds that a flight wants in a certain place, such as the thunderheads of "The High Road" (view/trips/sf.js). They stand still, and do not come and go
// like the others. Each is a pile of balls (puffs), built like the clouds of anime/clouds.js, which takes them from here and draws them as real clouds,
// with the light inside them. The classic look gets the same pile as solid heads (heads()).
import * as THREE from 'three';
import { R } from '../sim/planet.js';

// What stands now. clouds: from raise() · free: { c, r } places in the world where no other cloud may be in the way · dark: 0 … 1, how black the feet are ·
// storm: 0 … 1, how dark sky and air are round the camera · boltFlash: 0 … 1, how much of a lightning's light lies on sky, air and sea ·
// flash: up to four lightnings inside the clouds, place in the world and strength (sim/lightning.js) · n: counts the changes
export const standing = { clouds: [], free: [], dark: 0, storm: 0, boltFlash: 0, flash: [0, 1, 2, 3].map(() => new THREE.Vector4()), n: 0 };
export function stand(clouds = [], free = [], dark = 0) { Object.assign(standing, { clouds, free, dark, storm: 0, boltFlash: 0 }); standing.n++; for (const f of standing.flash) f.w = 0; }
// They stand as long as a flight's things are in the world (its view). build() is asked once, when they are needed first: [clouds, free, dark]
export function standWith(view, build) {
  const { show, hide } = view; let what = null;
  view.show = function (...a) { show.apply(this, a); stand(...(what ||= build())); }; view.hide = function (...a) { hide.apply(this, a); stand(); };
}

// The puffs of a thunderhead: [x, y, z, radius, bud, flat] in metres; y up from its base, the rest on the ground. bud: comes and goes ·
// flat: cut off level at this height, what is above it stays (below 0: at this height, what is under it stays).
//   W: how wide · H: how high · out: +1 or −1, the side (x) where it may spread, the other one stays clear · lean: how far the wind has pushed its head [x, z] · big: a whole mountain of cloud, else a single heap
// Warm air shoots up in one bubble after the other, so it is not a column but a mountain of round heads: a dome on top, shoulders round it, and steps going down far out on the open side.
export function thunderhead(r, { W, H, out = 1, lean = [0.1, 0.2], big = true, dome = [0.66, 1.06] }) {
  const list = [], any = k => (r() - 0.5) * k, ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  // core: part of a turret's spine, never left out, or there would be holes in it.
  const put = (x, y, z, q, bud = 0, core = 0) => list.push([x, y, z, q, bud, 0, core]);
  // How far a head may reach to the clear side: what is seen there has to be what the game calls a cloud. Broad at the foot, a dome at the top, and each head a little different: all of them up to one line make a wall.
  const clear = (x, q, y, k = 0) => { const lim = W * (1.12 - 0.10 * ease(0, 0.45, y / H) - 0.55 * ease(dome[0], dome[1], y / H)) * (k || 0.84 + 0.18 * r()); return out > 0 ? Math.max(x, q - lim) : Math.min(x, lim - q); };
  const turret = (x0, z0, Q, top, push = 1, core = 0) => {
    const at = f => [x0 + lean[0] * W * f * f * push, z0 + lean[1] * W * f * f * push], beat = r() * 6; let y = Q * 0.30, a = r() * 6;
    while (y < top - Q * 0.85) {   // up through its middle, wide and narrow in turn, with smaller heads all round
      const f = y / top, q = Q * (1.16 - 0.24 * f) * (0.90 + 0.12 * r() + 0.14 * Math.sin(f * top / Q * 1.4 + beat)), [cx, cz] = at(f), x = clear(cx + any(q * 0.4), q, y), z = cz + any(q * 0.4);
      put(x, y, z, q, 0, core);
      for (let i = 0; i < 3; i++) { a += 2.35 + any(0.9); const s = Math.max(28, q * (0.44 + 0.30 * r())), h = y + any(q * 0.8); put(clear(x + Math.cos(a) * q * 0.74, s, h), h, z + Math.sin(a) * q * 0.74, s, i === 2 ? 1 : 0); }
      y += q * 0.56;
    }
    const q = Q * 0.92, [x, z] = at(1), h = Math.max(top - q * 0.95, q * 0.5), n = Q > 62 ? 9 : Q > 42 ? 7 : 5, X = clear(x, q, h); put(X, h, z, q, 0, core);   // the dome, with heads growing out of it
    for (let i = 0; i < n; i++) { const e = 1.7 * Math.sqrt((i + 0.35) / n), b = i * 2.4 + a, s = Math.max(26, q * (0.38 + 0.26 * r())), k = h + Math.cos(e) * q * 0.72; put(clear(X + Math.sin(e) * Math.cos(b) * q * 0.80, s, k), k, z + Math.sin(e) * Math.sin(b) * q * 0.80, s, i % 4 === 3 ? 1 : 0); }
  };
  // The base: one broad dark plate, reaching out on the open side.
  const n = big ? 24 : 15, wide = big ? 1.42 : 1.16;
  for (let i = 0; i < n; i++) { const a = i * 2.4 + any(0.42), d = Math.sqrt((i + 0.45) / n) * (big ? 1.26 : 1.08), q = W * ((big ? 0.52 : 0.44) - 0.13 * d) * (0.90 + 0.18 * r()); put(clear(Math.cos(a) * d * W * wide + out * 0.62 * W, q, 0), q * (0.14 + 0.10 * r()), Math.sin(a) * d * W * wide, q, 0, i < 6 ? 1 : 0); }
  // Its turrets: along the way and out to the open side they get lower, each step a round shoulder.
  const t = (x, z, Q, h, push, core) => turret(out * W * x, W * z, W * Q, H * h, push, core);
  t(0.16, 0, 0.86, 1, 1, 1);
  t(0.80, any(0.4), 0.76, 0.84 + 0.08 * r(), 0.85, 1);
  t(0.10, -(0.62 + 0.12 * r()), 0.64, 0.66 + 0.12 * r(), 0.60, 1);
  t(0.14, 0.66 + 0.12 * r(), 0.66, 0.70 + 0.12 * r(), 0.65, 1);
  t(1.42 + 0.14 * r(), -(0.20 + 0.24 * r()), 0.68, 0.60 + 0.12 * r(), 0.44, 1);
  if (big) {
    t(0.86, -(0.86 + 0.2 * r()), 0.56, 0.46 + 0.12 * r(), 0.40);
    t(1.00, 0.88 + 0.2 * r(), 0.56, 0.48 + 0.12 * r(), 0.40);
  }
  t(2.02 + 0.18 * r(), any(0.72), 0.58, 0.40 + 0.10 * r(), 0.24);
  t(2.60 + 0.22 * r(), any(1.00), 0.46, 0.22 + 0.08 * r(), 0.12);
  t(0.02, -(1.16 + 0.16 * r()), 0.44, 0.30 + 0.10 * r(), 0.24);
  // The face it shows to the clear side: big heads one above the other, all the way out to where the game says that the cloud begins.
  if (big) for (let i = 0; i < 11; i++) { const y = H * (0.20 + 0.055 * i + 0.03 * r()), q = W * (0.36 + 0.12 * r()); put(clear(-out * 9e3, q, y, 0.86 + 0.18 * r()), y, W * (i % 3 - 1) * (0.34 + 0.12 * r()), q); }
  // Heads that are mostly buried in a bigger one are never seen: they go, there is only room for so many (LEVELS in anime/volume.js).
  const kept = []; for (const p of list) if (p[4] || p[6] || !kept.some(o => !o[4] && o[3] > p[3] && Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) + p[3] * 0.72 < o[3])) kept.push(p);
  return kept.map(p => p.slice(0, 6));
}

// Sets such a pile up in the world. at: the direction from the Earth's middle · base: how high its flat foot is (m) · X, Z: directions there that x and z mean
export function raise(r, puffs, { at, base, X, Z }) {
  const up = new THREE.Vector3(...at), x_ = new THREE.Vector3(...X), z_ = new THREE.Vector3(...Z), p = new THREE.Vector3(), foot = up.clone().multiplyScalar(R + base + 60), wrap = x => x - Math.floor(x); let far = 0;
  const puff = puffs.map(([x, h, z, q, bud, flat]) => {
    const d = p.copy(up).multiplyScalar(R + base).addScaledVector(x_, x).addScaledVector(z_, z).normalize().clone(), s = r(); far = Math.max(far, Math.hypot(x, z) + (flat ? Math.sqrt(Math.max(0, q * q - (Math.abs(flat) - h) ** 2)) : q));
    return { d, h, r: q, bud, own: 0, beat: 16 + 20 * wrap(s * 13.7), at: wrap(s * 7.1), out: p.copy(d).multiplyScalar(R + base + h).sub(foot).normalize().clone(), flat: flat ? Math.sign(flat) * (base + Math.abs(flat)) : 0 };
  });
  return { c: up.multiplyScalar(R + base), base, from: 0, n: puff.length, r: far, puff };
}

// The same pile as sculpted volumetric-billow heads for the classic look, in its own frame (y up, 0 at the base). In the painted look it is not drawn.
const HEAD = new THREE.IcosahedronGeometry(1, 2);
const CLOUD_VERT_PARS = /* glsl */`
  varying vec3 vCloudW, vCloudL, vCloudN;
  varying float vCloudH;
  uniform float uCloudH;
`;
const CLOUD_VERT_DISP = /* glsl */`
  #include <begin_vertex>
  vec4 cw0 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    cw0 = instanceMatrix * cw0;
  #endif
  vec3 cw = (modelMatrix * cw0).xyz;
  // Swellings of three sizes, or one would see the balls.
  float b1 = sin(cw.x * 0.022 + cw.z * 0.017) * cos(cw.y * 0.026 - cw.x * 0.015);
  float b2 = sin(cw.z * 0.045 - cw.y * 0.037) * cos(cw.x * 0.041 + cw.z * 0.031);
  float b3 = sin((cw.x + cw.y - cw.z) * 0.058);
  transformed += objectNormal * (0.145 * b1 + 0.075 * b2 + 0.038 * b3);
  vec4 cw1 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    cw1 = instanceMatrix * cw1;
  #endif
  vCloudL = cw1.xyz;
  vCloudW = (modelMatrix * cw1).xyz;
  vec3 cObjN = objectNormal;
  #ifdef USE_INSTANCING
    cObjN = mat3(instanceMatrix) * cObjN;
  #endif
  vCloudN = normalize(mat3(modelMatrix) * cObjN);
  vCloudH = clamp(cw1.y / max(uCloudH, 40.0), 0.0, 1.15);
`;
const CLOUD_FRAG_PARS = /* glsl */`
  varying vec3 vCloudW, vCloudL, vCloudN;
  varying float vCloudH;
  uniform float uCloudHot, uCloudDark;
  uniform vec3 uFlashPos;
  float clHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float clNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(clHash(i), clHash(i + vec3(1, 0, 0)), f.x), mix(clHash(i + vec3(0, 1, 0)), clHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(clHash(i + vec3(0, 0, 1)), clHash(i + vec3(1, 0, 1)), f.x), mix(clHash(i + vec3(0, 1, 1)), clHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float clFbm(vec3 p) { return clNoise(p) * 0.56 + clNoise(p * 2.17 + 7.3) * 0.30 + clNoise(p * 4.45 + 15.1) * 0.14; }
`;
const CLOUD_FRAG_SHADE = /* glsl */`
  vec3 upW = normalize(vCloudW), Vw = normalize(cameraPosition - vCloudW);
  // Small lumps in the light, which hide the seams between the balls.
  vec3 np = vCloudW * 0.017;
  float n0 = clFbm(np), n2 = clFbm(vCloudW * 0.048 + 4.2);
  vec3 grad = vec3(clFbm(np + vec3(0.22, 0.0, 0.0)) - n0, clFbm(np + vec3(0.0, 0.22, 0.0)) - n0, clFbm(np + vec3(0.0, 0.0, 0.22)) - n0);
  vec3 Nw = normalize(vCloudN - grad * 1.45);
  float billow = clamp(n0 * 0.64 + n2 * 0.36, 0.0, 1.0);
  float crease = smoothstep(0.26, 0.74, billow);
  float topK = smoothstep(0.06, 0.88, vCloudH + (billow - 0.5) * 0.26);
  // The sun wraps round the heads, and shines through their rims from behind.
  vec3 sunW = vec3(0.0, 1.0, 0.0);
  #if NUM_DIR_LIGHTS > 0
    sunW = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
  #endif
  float ndl = dot(Nw, sunW);
  float wrapSun = smoothstep(-0.35, 0.72, ndl + (billow - 0.5) * 0.42);
  float ndu = 0.5 + 0.5 * dot(Nw, upW);
  float backRim = pow(max(dot(-Vw, sunW), 0.0), 5.0) * pow(1.0 - max(dot(Nw, Vw), 0.0), 1.5);
  // From the feet to the heads: a friendly cloud and a thundercloud.
  vec3 fairBase = vec3(0.42, 0.52, 0.68), fairMid = vec3(0.76, 0.83, 0.90), fairLit = vec3(1.04, 1.01, 0.95);
  vec3 stormBase = vec3(0.030, 0.052, 0.110), stormMid = vec3(0.17, 0.25, 0.37), stormLit = mix(vec3(0.46, 0.57, 0.71), vec3(1.02, 0.99, 0.94), smoothstep(0.45, 0.95, vCloudH));
  vec3 cBase = mix(fairBase, stormBase, uCloudDark);
  vec3 cMid = mix(fairMid, stormMid, uCloudDark);
  vec3 cLit = mix(fairLit, stormLit, uCloudDark);
  float litMask = clamp(wrapSun * (0.32 + 0.68 * topK) * (0.62 + 0.38 * crease), 0.0, 1.0);
  float skyMask = clamp(ndu * 0.58 + topK * 0.48 + (crease - 0.5) * 0.28, 0.0, 1.0);
  vec3 cloudCol = mix(cBase, cMid, smoothstep(0.14, 0.72, skyMask));
  cloudCol = mix(cloudCol, cLit * (1.0 + 0.30 * uCloudDark * topK), smoothstep(0.22, 0.72, litMask));
  cloudCol *= 1.0 - 0.18 * (1.0 - crease) * uCloudDark * (1.0 - 0.6 * topK);
  float lightScale = clamp(dot(outgoingLight, vec3(0.299, 0.587, 0.114)) * 0.85 + 0.30, 0.08, 1.38);
  outgoingLight = cloudCol * mix(lightScale, max(lightScale, 0.92), litMask * topK * 0.75);
  outgoingLight += vec3(0.95, 0.97, 1.04) * backRim * (0.42 + 0.48 * topK) * lightScale;
  // Lightning inside: bright round the place, soon less farther off.
  if (uCloudHot > 0.005) {
    float fd = distance(vCloudL, uFlashPos);
    float core = exp(-fd / 95.0), bloom = exp(-fd / 240.0);
    float cavity = 0.28 + 1.25 * (1.0 - crease);
    vec3 boltAdd = (vec3(0.76, 0.86, 1.30) * core * 1.25 + vec3(0.28, 0.38, 1.02) * bloom * 0.78) * uCloudHot * cavity * 0.6;
    outgoingLight += boltAdd / (1.0 + boltAdd * 0.50);
  }
  #include <opaque_fragment>
`;
export function heads(puffs, H, { storm = 0 } = {}) {
  puffs = puffs.flatMap((P, i) => {
    const [x, y, z, q, , flat] = P; if (!flat) return [P];
    const at = Math.abs(flat), half = Math.sqrt(Math.max(1, q * q - (at - y) ** 2)), thick = flat < 0 ? at - (y - q) : y + q - at;   // an anvil is a crowd of low billowing heads
    return Array.from({ length: 24 }, (_, k) => {
      const a = k * 2.4 + i, d = Math.sqrt((k + 0.5) / 24), s = half * (0.44 - 0.15 * d), t = thick * (1.05 - d * d * 0.78);
      return [x + Math.cos(a) * d * half * 0.88, flat < 0 ? at - t * 0.76 : at, z + Math.sin(a) * d * half * 0.88, s, 0, at, t];
    });
  });
  const uHot = { value: 0 }, uDark = { value: storm }, uCloudH = { value: H }, uFlashPos = { value: new THREE.Vector3(0, H * 0.4, 0) };
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#3e4a66', emissiveIntensity: 0.20 });
  mat.userData.uHot = uHot; mat.userData.uDark = uDark; mat.userData.uFlashPos = uFlashPos;
  mat.userData.painted = new THREE.MeshBasicMaterial({ visible: false });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uCloudHot = uHot; sh.uniforms.uCloudDark = uDark; sh.uniforms.uCloudH = uCloudH; sh.uniforms.uFlashPos = uFlashPos;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${CLOUD_VERT_PARS}`)
      .replace('#include <begin_vertex>', CLOUD_VERT_DISP);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${CLOUD_FRAG_PARS}`)
      .replace('#include <opaque_fragment>', CLOUD_FRAG_SHADE);
  };
  mat.customProgramCacheKey = () => 'standing-billow-cloud-v2';
  const m = new THREE.InstancedMesh(HEAD, mat, puffs.length), O = new THREE.Object3D();
  puffs.forEach(([x, y, z, q, , flat, thick], i) => {
    if (flat) { O.position.set(x, y + thick * 0.38, z); O.scale.set(q, thick * 0.54, q); }
    else { O.position.set(x, Math.max(y, q * 0.42), z); O.scale.set(q * 0.98, q * 0.90, q * 0.98); }
    O.updateMatrix(); m.setMatrixAt(i, O.matrix);
  });
  m.computeBoundingSphere(); return m;
}
