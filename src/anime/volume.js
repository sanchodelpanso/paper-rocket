// The clouds as a solid thing: 3D textures around the camera that say, for every place in the cloud layer, how deep inside a cloud
// it is (shape), and how much sun and sky gets there (glow). cloudPass.js walks through them, one ray per pixel.
//
// There are three boxes inside each other, fine near the camera and coarse far away (LEVELS), stacked in one texture. Their cells
// are fixed to the clouds: when the camera moves, cells that fall out on one side are reused on the other (the texture wraps), so
// what stays in the box keeps exactly the same values and nothing shimmers. Everything is redrawn all the time, a few layers a
// frame, so clouds can grow, melt and be torn.
//
// "Up" is the height above the sea; the other two axes are a flat map of the Earth around a middle point (stereographic: angles stay
// true, so round puffs stay round). When the camera gets too far from that point, a second set of textures is made around a new one.
import * as THREE from 'three';
import { R } from '../sim/planet.js';

// The cloud layer: from H0 up, LAYERS slices. The first FINE of them are DH metres apart (all ordinary clouds end below KNEE), the rest DH2 (only thunderheads and the clouds of a few flights reach up there: view/standing.js).
export const H0 = 105, DH = 10.5, LAYERS = 64, FINE = 19, KNEE = H0 + DH * FINE, DH2 = 25.2, H1 = KNEE + DH2 * (LAYERS - FINE);
const heightOf = i => (i < FINE ? H0 + i * DH : KNEE + (i - FINE) * DH2);   // slice → height; sliceOf() in VOLUME is its twin
const N = 256, GN = 128, GL = 24;                                       // cells across; the same for the glow, and its slices
const LEVELS = [{ g: 4, out: 60, in: 40, max: 2400, step: 8 }, { g: 12, out: 120, in: 60, max: 8000, step: 3 }, { g: 44, out: 260, in: 90, max: 16000, step: 2 }];
//               g: metres a cell · out, in: how far outside and inside a cloud depth is kept (m) · max: puffs · step: slices redrawn a frame
LEVELS.forEach((l, k) => { l.k = k; });
const TURN = Math.cos(1200 / R);                                        // the map's middle moves when the camera is this far from it
const f = x => x.toFixed(6), pick = (k, a) => `(${k} == 0 ? ${f(a[0])} : ${k} == 1 ? ${f(a[1])} : ${f(a[2])})`;

// For every shader that reads the volume. Places are in the clouds' own frame, Earth-centred.
export const VOLUME = /* glsl */`
  precision highp sampler3D;
  uniform highp sampler3D tShape, tGlow, tNoise; uniform mat3 uChart; uniform vec2 uBox[3];
  const float ER = ${f(R)}, H0 = ${f(H0)}, H1 = ${f(H1)};
  float sliceOf(float h) { return h < ${f(KNEE)} ? (h - H0) / ${f(DH)} : ${f(FINE)} + (h - ${f(KNEE)}) / ${f(DH2)}; }
  float cellOf(int k) { return ${pick('k', LEVELS.map(l => l.g))}; }
  // Place on the flat map: metres east-ish and north-ish of its middle, height above the sea.
  vec3 toChart(vec3 p) { float r = length(p); vec3 q = uChart * (p / r); return vec3(q.xz * (2.0 * ER / (1.0 + q.y)), r - ER); }
  vec3 fromChart(vec3 c) { vec2 a = c.xy / (2.0 * ER); float s = dot(a, a); return (vec3(2.0 * a.x, 1.0 - s, 2.0 * a.y) / (1.0 + s)) * uChart * (ER + c.z); }
  // Which box a place is read from. j (−1 … 1) frays the border between two.
  int levelOf(vec2 c, float j) {
    for (int k = 0; k < 2; k++) { vec2 d = abs(c - uBox[k]); if (max(d.x, d.y) * (1.0 + 0.10 * abs(j)) < cellOf(k) * ${f(N * 0.46)}) return k; }
    return 2;
  }
  float edgeOf(vec2 c) { vec2 d = abs(c - uBox[2]); return max(d.x, d.y) / (cellOf(2) * ${f(N * 0.46)}); }   // 1 where the last box ends
  // x: metres inside a cloud (below 0: at least that far from one) · y: metres inside a hole
  vec2 shapeAt(vec3 c, int k) {
    vec2 t = textureLod(tShape, vec3(c.xy / (cellOf(k) * ${f(N)}), (float(k) * ${f(LAYERS)} + clamp(sliceOf(c.z), 0.5, ${f(LAYERS - 0.5)})) / ${f(3 * LAYERS)}), 0.0).rg;
    float o = ${pick('k', LEVELS.map(l => l.out))}, i = ${pick('k', LEVELS.map(l => l.in))}; return vec2(t.r * (o + i) - o, t.g * 60.0 - 20.0);
  }
  // The boxes melt into each other: which one a place is read from, and w, how much of the next, coarser one goes with it. (A border frayed by chance showed as hairs on a cloud that stands across it.)
  int levelIn(vec2 c, out float w) {
    w = 0.0; for (int k = 0; k < 2; k++) { vec2 d = abs(c - uBox[k]); float e = max(d.x, d.y) / (cellOf(k) * ${f(N * 0.46)}); if (e < 1.0) { w = smoothstep(0.84, 1.0, e); return k; } }
    return 2;
  }
  vec2 shapeIn(vec3 c, int k, float w) { vec2 s = shapeAt(c, k); return w > 0.0 ? mix(s, shapeAt(c, k + 1), w) : s; }
  // x: sunlight that gets there · y: light of the sky
  vec2 glowAt(vec3 c, int k) { return textureLod(tGlow, vec3(c.xy / (cellOf(k) * ${f(N)}), (float(k) * ${f(GL)} + clamp(sliceOf(c.z) * ${f(GL / LAYERS)}, 0.5, ${f(GL - 0.5)})) / ${f(3 * GL)}), 0.0).rg; }
  vec2 glowIn(vec3 c, int k, float w) { vec2 g = glowAt(c, k); return w > 0.0 ? mix(g, glowAt(c, k + 1), w) : g; }`;

const QUAD = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';

// One slice of shape: every puff (and hole) drawn as a disc that holds the distance to its surface; where they meet the greater wins.
const PUFF_VERT = /* glsl */`
  attribute vec4 aAt; attribute vec3 aHow;   // map place, height, radius · scale of the map there, height of the cloud's flat base (below 0: of its flat top), 1 for a hole
  uniform float uG, uZ, uOut; flat varying vec4 vAt; flat varying vec3 vHow;
  void main() {
    vAt = aAt; vHow = aHow; float far = aAt.w + (aHow.z > 0.5 ? 20.0 : uOut), dz = uZ - aAt.z, half2 = far * far - dz * dz;
    if (half2 <= 0.0 || (aHow.z < 0.5 && (aHow.y < 0.0 ? uZ > uOut - aHow.y : uZ < aHow.y - uOut))) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
    vec2 at = mod(aAt.xy / uG, ${f(N)}); at += position.z * vec2(at.x < ${f(N / 2)} ? 1.0 : -1.0, 0.0) * ${f(N)} + uv.x * vec2(0.0, at.y < ${f(N / 2)} ? 1.0 : -1.0) * ${f(N)};   // the texture wraps: up to four copies
    gl_Position = vec4((at + position.xy * (sqrt(half2) / (aHow.x * uG) + 1.0)) / ${f(N / 2)} - 1.0, 0.0, 1.0);
  }`;
const PUFF_FRAG = /* glsl */`
  uniform float uG, uZ, uOut, uIn; uniform vec2 uMin; flat varying vec4 vAt; flat varying vec3 vHow;
  void main() {
    vec2 at = (uMin + mod(gl_FragCoord.xy - uMin, ${f(N)})) * uG; float s = vAt.w - length(vec3((at - vAt.xy) * vHow.x, uZ - vAt.z));
    gl_FragColor = vHow.z > 0.5 ? vec4(0.0, (s + 20.0) / 60.0, 0.0, 0.0) : vec4((min(s, vHow.y < 0.0 ? -vHow.y - uZ : uZ - vHow.y) + uOut) / (uOut + uIn), 0.0, 0.0, 0.0);
  }`;

// One slice of glow: from every cell a walk toward the sun and one straight up, adding up the cloud on the way.
const GLOW_FRAG = /* glsl */`
  ${VOLUME}
  uniform float uZ; uniform int uK; uniform vec2 uMin; uniform vec3 uToSun;
  float thick(vec3 p) { vec3 c = toChart(p); if (c.z > H1 || c.z < H0) return 0.0; int k = max(uK, levelOf(c.xy, 0.0)); vec2 s = shapeAt(c, k); return smoothstep(2.0, 20.0, s.x - max(s.y + 4.0, 0.0)); }
  void main() {
    vec2 at = (uMin + mod(gl_FragCoord.xy * ${f(N / GN)} - uMin, ${f(N)})) * cellOf(uK); vec3 p = fromChart(vec3(at, uZ)), up = normalize(p);
    float sun = 0.0, sky = 0.0, s = 5.0, d = 9.0;
    for (int i = 0; i < 9; i++) { sun += thick(p + uToSun * (s + d * 0.5)) * d; s += d; d *= 1.42; }
    s = 4.0; d = 14.0; for (int i = 0; i < 5; i++) { sky += thick(p + (up + uToSun * 0.15) * (s + d * 0.5)) * d; s += d; d *= 1.6; }
    gl_FragColor = vec4(exp(-sun * 0.020), exp(-sky * 0.016), 0.0, 1.0);
  }`;

// The noise that turns smooth puffs into cauliflower: a block of 128³ that fits onto itself on every side.
// r: heaps of round lumps in three sizes · g: smooth drifting wisps
const NOISE_FRAG = /* glsl */`
  uniform float uZ;
  vec3 h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float lumps(vec3 p, float n) { p *= n; vec3 i = floor(p), f = fract(p); float m = 9.0; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 o = vec3(float(x), float(y), float(z)), d = o + 0.1 + 0.8 * h3(mod(i + o, n) + n * 7.0) - f; m = min(m, dot(d, d)); } return 1.0 - min(m * 1.15, 1.0); }
  float grad(vec3 i, vec3 f, float n) { return dot(h3(mod(i, n) + n * 3.0) * 2.0 - 1.0, f); }
  float smoothN(vec3 p, float n) { p *= n; vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(mix(grad(i, f, n), grad(i + vec3(1, 0, 0), f - vec3(1, 0, 0), n), u.x), mix(grad(i + vec3(0, 1, 0), f - vec3(0, 1, 0), n), grad(i + vec3(1, 1, 0), f - vec3(1, 1, 0), n), u.x), u.y),
               mix(mix(grad(i + vec3(0, 0, 1), f - vec3(0, 0, 1), n), grad(i + vec3(1, 0, 1), f - vec3(1, 0, 1), n), u.x), mix(grad(i + vec3(0, 1, 1), f - vec3(0, 1, 1), n), grad(i + vec3(1, 1, 1), f - vec3(1, 1, 1), n), u.x), u.y), u.z); }
  void main() {
    vec3 p = vec3(gl_FragCoord.xy / 128.0, uZ); float w = smoothN(p, 4.0) + 0.5 * smoothN(p, 8.0) + 0.25 * smoothN(p, 16.0) + 0.12 * smoothN(p, 32.0);
    vec3 q = p + 0.018 * vec3(smoothN(p + 0.31, 4.0), smoothN(p + 0.57, 4.0), smoothN(p + 0.83, 4.0));
    gl_FragColor = vec4(lumps(q, 4.0) * 0.50 + lumps(q, 9.0) * 0.32 + lumps(q, 19.0) * 0.18, 0.5 + 0.5 * w, 0.0, 1.0);
  }`;

const target = (w, d, o = {}) => { const t = new THREE.WebGL3DRenderTarget(w, w, d, { format: THREE.RGFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o }); t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping; return t; };

export class Volume {
  constructor(renderer, clouds) {
    this.r = renderer; this.clouds = clouds; this.cam = new THREE.Camera(); this.v = new THREE.Vector3(); this.clear = new THREE.Color(); this.spare = null;
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const scene = m => { const s = new THREE.Scene(); m.frustumCulled = false; s.add(m); s.matrixWorldAutoUpdate = false; return s; };
    this.u = { tShape: { value: null }, tGlow: { value: null }, tNoise: { value: null }, uChart: { value: new THREE.Matrix3() }, uBox: { value: LEVELS.map(() => new THREE.Vector2()) } };
    this.puffM = new THREE.ShaderMaterial({ uniforms: { uG: { value: 1 }, uZ: { value: 0 }, uOut: { value: 1 }, uIn: { value: 1 }, uMin: { value: new THREE.Vector2() } }, vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.sets = LEVELS.map(l => {
      const g = new THREE.InstancedBufferGeometry(), P = [], U = [], I = [];   // position.z and uv.x: which of the four copies
      for (let k = 0; k < 4; k++) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, k & 1); U.push(k >> 1, 0); } I.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
      const dyn = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(l.max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
      return { g, at: dyn('aAt', 4), how: dyn('aHow', 3), scene: scene(new THREE.Mesh(g, this.puffM)), min: new THREE.Vector2(), next: 0 };
    });
    this.glowM = new THREE.ShaderMaterial({ uniforms: { ...this.u, tShape: { value: null }, uChart: { value: null }, uBox: { value: null }, uZ: { value: 0 }, uK: { value: 0 }, uMin: { value: new THREE.Vector2() }, uToSun: { value: new THREE.Vector3() } }, vertexShader: QUAD, fragmentShader: GLOW_FRAG, depthTest: false, depthWrite: false, toneMapped: false });
    this.glowS = scene(new THREE.Mesh(tri, this.glowM));
    this.noise = this.makeNoise(tri, scene); this.u.tNoise.value = this.noise.texture; this.now = null;
    renderer.domElement.addEventListener('webglcontextrestored', () => { this.empty = () => { this.makeNoise(tri, scene, this.noise); this.now = null; }; });   // the graphics were taken away and came back empty: everything is drawn anew
  }

  makeNoise(tri, scene, t = target(128, 128, { minFilter: THREE.LinearMipmapLinearFilter })) {
    const n = 128, m = new THREE.ShaderMaterial({ uniforms: { uZ: { value: 0 } }, vertexShader: QUAD, fragmentShader: NOISE_FRAG, depthTest: false, depthWrite: false, toneMapped: false }), s = scene(new THREE.Mesh(tri, m));
    t.texture.wrapR = THREE.RepeatWrapping;
    this.quietly(() => { for (let i = 0; i < n; i++) { m.uniforms.uZ.value = (i + 0.5) / n; t.texture.generateMipmaps = i === n - 1; this.r.setRenderTarget(t, i); this.r.render(s, this.cam); } });
    m.dispose(); return t;
  }
  // Draw into our own textures without anyone noticing.
  quietly(draw) {
    const r = this.r, was = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.autoUpdate, a = r.getClearAlpha(); r.getClearColor(this.clear);
    try { r.autoClear = true; r.shadowMap.autoUpdate = false; r.setClearColor(0x000000, 0); draw(); } finally { r.autoClear = auto; r.shadowMap.autoUpdate = sh; r.setClearColor(this.clear, a); r.setRenderTarget(was); }
  }

  // A set of textures around a new middle of the map.
  around(dir, use) {
    const b = use || { shape: target(N, 3 * LAYERS), glow: target(GN, 3 * GL), chart: new THREE.Matrix3(), box: LEVELS.map(() => new THREE.Vector2()), A: new THREE.Vector3(), X: new THREE.Vector3(), Z: new THREE.Vector3() };
    b.A.copy(dir).normalize(); b.X.set(0.31, 0.22, 0.925).cross(b.A).normalize(); b.Z.crossVectors(b.X, b.A);
    b.chart.set(b.X.x, b.X.y, b.X.z, b.A.x, b.A.y, b.A.z, b.Z.x, b.Z.y, b.Z.z); return b;
  }
  toMap(b, p) { const L = p.length(), k = 2 * R / (1 + p.dot(b.A) / L) / L; return [p.dot(b.X) * k, p.dot(b.Z) * k]; }

  // One slice of level k: 0 … LAYERS − 1 shape, after that glow.
  slice(b, k, i) {
    const l = LEVELS[k], S = this.sets[k], r = this.r;
    if (i === 0) { const [x, y] = this.toMap(b, this.camAt), cx = Math.round(x / l.g / 2) * 2, cy = Math.round(y / l.g / 2) * 2; S.min.set(cx - N / 2, cy - N / 2); b.box[k].set(cx * l.g, cy * l.g); S.g.instanceCount = this.clouds.fill(b, l, S, this); }
    if (i < LAYERS) {
      const u = this.puffM.uniforms; u.uG.value = l.g; u.uOut.value = l.out; u.uIn.value = l.in; u.uMin.value.copy(S.min); u.uZ.value = heightOf(i + 0.5);
      r.setRenderTarget(b.shape, k * LAYERS + i); r.render(S.scene, this.cam);
    } else {
      const u = this.glowM.uniforms, j = i - LAYERS; u.tShape.value = b.shape.texture; u.uChart.value = b.chart; u.uBox.value = b.box; u.uK.value = k; u.uMin.value.copy(S.min); u.uZ.value = heightOf((j + 0.5) * LAYERS / GL); u.uToSun.value.copy(this.toSun);
      r.setRenderTarget(b.glow, k * GL + j); r.render(this.glowS, this.cam);
    }
  }
  // All of a level at once: after a jump, or when the camera is too fast for the steps.
  whole(b, k) { for (let i = 0; i < LAYERS + GL; i++) this.slice(b, k, i); this.sets[k].next = 0; }

  // Once a frame. cam: the camera in the clouds' frame; toSun: the way to the light, there too. Returns true after a jump.
  update(cam, toSun) {
    this.camAt = cam; this.toSun = toSun; const ALL = LAYERS + GL; let jump = false; if (this.empty) { this.empty(); this.empty = null; }
    this.quietly(() => {
      const d = this.v.copy(cam).normalize();
      if (!this.now || this.now.A.dot(d) < Math.cos(2600 / R)) { this.now = this.around(d, this.now); if (this.moving) { this.spare = this.moving.b; this.moving = null; } for (const k of [2, 1, 0]) this.whole(this.now, k); jump = true; return; }
      if (this.moving) {   // a new middle: made in the second set, coarse level first, then swapped
        const m = this.moving; for (let n = 0; n < 16 && m.k >= 0; n++) { this.slice(m.b, m.k, m.i); if (++m.i === ALL) { m.i = 0; m.k--; } }
        if (m.k < 0) { this.spare = this.now; this.now = m.b; this.moving = null; for (const s of this.sets) s.next = 0; } return;
      }
      const b = this.now; if (b.A.dot(d) < TURN) { this.moving = { b: this.around(d, this.spare), k: 2, i: 0 }; return; }
      const [x, y] = this.toMap(b, cam);
      LEVELS.forEach((l, k) => {
        const S = this.sets[k], off = Math.max(Math.abs(x - b.box[k].x), Math.abs(y - b.box[k].y)) / l.g; if (off > 9) { this.whole(b, k); return; }
        for (let n = 0; n < l.step; n++) { this.slice(b, k, S.next); S.next = (S.next + 1) % ALL; }
      });
    });
    const b = this.now; this.u.tShape.value = b.shape.texture; this.u.tGlow.value = b.glow.texture; this.u.uChart.value.copy(b.chart); this.u.uBox.value.forEach((v, k) => v.copy(b.box[k]));
    return jump;
  }
  dispose() { for (const b of [this.now, this.spare, this.moving?.b]) { b?.shape.dispose(); b?.glow.dispose(); } this.now = this.spare = this.moving = null; }
}
