// The tail of the jet: a nozzle of steel petals that opens and closes, the glowing pipe behind it, and the fire that comes out.
// As on a real one the petals stand open while the engine idles, close to a narrow mouth as the push grows (a narrow mouth makes the gas faster), and swing wide open for the big fire at full power.
// The fire is a volume, not a skin: every pixel's ray walks through the jet of gas, so it looks right from the side and straight from behind, where the camera mostly is.
// A white heart, a chain of bright diamonds in it (the gas swings wide and narrow as it leaves faster than sound), gold and orange round it, a rose-coloured veil at its end; painted in tones with brushed borders.
//   const tail = new JetTail(); body.add(tail.group); tail.set({ push, air, n, heat, lit, flare }, dt, t)     body frame of the jet: it burns toward −x
import * as THREE from 'three';
import { clamp, smooth } from '../sim/planet.js';

const N = 12, ROWS = 7, COLS = 5, X0 = -4.70, LONG = 0.52, R0 = 0.408, SHUT = 0.265, WIDE = 0.43;   // petals, their grid, where they are hinged, how long, how wide the mouth is there, at its narrowest and widest (m)
const mix = (a, b, k) => a + (b - a) * k, col = c => new THREE.Color(c);
// Steel that has been hot for years: grey at the hinge, then blue, straw, bronze, and soot at the tip.
const HEAT = [[0, '#a3abb3'], [0.28, '#98a0ad'], [0.50, '#7686ad'], [0.68, '#a58a78'], [0.84, '#9a6f4c'], [1, '#4a3f3b']].map(([s, c]) => [s, col(c)]);
const steel = (s, out = new THREE.Color()) => { let i = 1; while (i < HEAT.length - 1 && s > HEAT[i][0]) i++; const [a, A] = HEAT[i - 1], [b, B] = HEAT[i]; return out.copy(A).lerp(B, clamp((s - a) / (b - a), 0, 1)); };

const NOISE = /* glsl */`float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }`;
const RAMP = /* glsl */`vec3 glow(float k) { vec3 c = mix(vec3(0.012, 0.008, 0.008), vec3(0.30, 0.030, 0.008), smoothstep(0.02, 0.30, k)); c = mix(c, vec3(1.0, 0.19, 0.030), smoothstep(0.24, 0.52, k)); c = mix(c, vec3(1.0, 0.55, 0.14), smoothstep(0.50, 0.74, k)); return mix(c, vec3(1.0, 0.90, 0.62), smoothstep(0.74, 0.98, k)); }`;
// The inside: petals and pipe glow the more the deeper one looks (aS: 0 at the turbine … 1 at the petals' tips). The disc at the end is the turbine: a dark hub, the ring that holds the flame, blades that flicker past.
const IN_V = `attribute float aS; varying float vS; varying vec3 vP; void main() { vec3 transformed = position; vS = aS; vP = position;
  #include <project_vertex>
}`;
const IN_F = /* glsl */`uniform float uHeat, uT, uFan; varying float vS; varying vec3 vP;
  ${NOISE} ${RAMP}
  void main() {
    float a = atan(vP.z, vP.y), r = length(vP.yz), k;
    if (vS < -0.5) { float ring = smoothstep(0.022, 0.012, abs(r - 0.265)), blades = 0.5 + 0.5 * sin(a * 22.0 + uFan), hub = smoothstep(0.17, 0.13, r); k = uHeat * (1.10 - 0.26 * blades * smoothstep(0.16, 0.30, r)) * (1.0 - 0.60 * ring) * (1.0 - 0.80 * hub) + 0.06 * (n2(vec2(a * 3.0, uT * 9.0)) - 0.5) * uHeat; }
    else { float seam = smoothstep(0.93, 1.0, abs(fract(a / 6.2832 * 12.0) * 2.0 - 1.0)) * step(0.5, vS), rib = smoothstep(0.80, 1.0, sin(vS * 70.0)) * step(vS, 0.46); k = uHeat * (1.02 - 1.55 * vS + 0.62 * vS * vS) * (1.0 - 0.45 * seam - 0.30 * rib) + uHeat * 0.10 * (n2(vec2(a * 4.0, vS * 5.0 - uT * 7.0)) - 0.5); }
    gl_FragColor = vec4(glow(clamp(k, 0.0, 1.0)), 1.0);
    #include <colorspace_fragment>
  }`;

// The fire. In its own frame it runs from 0 to uLen along −y, uR: the radius of the mouth.
const FIRE_V = /* glsl */`uniform float uLen, uR; varying vec3 vP; varying vec3 vEye; varying float vNear;
  void main() { vec3 transformed = vec3(position.x * uR * 2.1, position.y * uLen, position.z * uR * 2.1); vP = transformed; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  #include <project_vertex>
  vNear = -mvPosition.z - projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0) * 1.1;
}`;
const FIRE_F = /* glsl */`uniform float uLen, uR, uT, uPow, uBig, uAir; varying vec3 vP, vEye; varying float vNear;
  ${NOISE}
  void main() {
    vec3 d = normalize(vP - vEye), o = vP; float wide = uR * 2.1;
    // Where the ray leaves the cylinder round the fire.
    float A = dot(d.xz, d.xz), B = dot(o.xz, d.xz), C = dot(o.xz, o.xz) - wide * wide, end = A > 1e-5 ? (-B + sqrt(max(B * B - A * C, 0.0))) / A : 1e3; end = min(end, d.y < 0.0 ? (-uLen - o.y) / d.y : d.y > 0.0 ? -o.y / d.y : 1e3); if (end <= 0.0) discard;
    float step_ = end / 22.0, j = h(gl_FragCoord.xy) * 0.35 + 0.3, G = 0.0, H = 0.0, V = 0.0, cell = uR * mix(3.6, 2.35, uAir) / uLen;
    for (int i = 0; i < 22; i++) {
      vec3 p = o + d * step_ * (float(i) + j); float v = -p.y / uLen, r = length(p.xz) / uR; if (v < 0.0 || v > 1.0) continue; float a = atan(p.z, p.x);
      // Streaks of gas, long and fast; toward the end they curl.
      float s = n2(vec2(a * 2.2 + 11.0, v * 3.2 - uT * 7.0)) * 0.60 + n2(vec2(a * 4.6 - v * 2.0, v * 8.0 - uT * 15.0)) * 0.40 - 0.5, tail = 1.0 - v;
      float swing = 0.10 * uBig * cos(6.2832 * v / cell) * exp(-v * 3.2), body = (0.94 + swing + mix(1.15, 0.16, uAir) * v) * pow(tail, 0.52) * (1.0 + s * (0.10 + 0.95 * v)), core = (0.60 + 1.7 * swing) * pow(max(1.0 - v * 1.55, 0.0), 0.75) * (1.0 + 0.25 * s);
      float b = smoothstep(body, body * 0.45, r), c = core > 0.01 ? smoothstep(core, core * 0.35, r) : 0.0;
      float at = v / cell, dn = fract(at) - 0.5, k = floor(at), dia = uBig * exp(-0.36 * k) * step(k, 6.0) * smoothstep(1.05, 0.35, pow(pow(abs(dn) * 2.4, 1.35) + pow(r / 0.52, 1.35), 0.74)) * (0.90 + 0.35 * s);   // the diamonds
      G += (b * (0.55 + 0.45 * tail) * (0.80 + 0.8 * s) + c * 0.9 + dia * 2.2) * step_; H += (c * 1.0 + dia * 3.4) * step_; V += b * step_;
    }
    G /= uR; H /= uR; V /= uR; float g = G * uPow, hot = H * uPow, w = 0.05 + fwidth(g) * 0.8;
    // Tones from the rim to the heart.
    vec3 c = mix(vec3(0.80, 0.16, 0.22), vec3(0.98, 0.30, 0.07), smoothstep(0.26 - w, 0.26 + w, g)); c = mix(c, vec3(1.0, 0.55, 0.12), smoothstep(0.62 - w, 0.62 + w, g)); c = mix(c, vec3(1.0, 0.80, 0.34), smoothstep(0.62, 1.05, hot + g * 0.18)); c = mix(c, vec3(1.0, 0.975, 0.88), smoothstep(1.02, 1.42, hot + g * 0.10));
    c = mix(vec3(0.55, 0.62, 1.0) * (0.55 + 0.45 * c), c, 0.35 + 0.65 * uAir);   // in thin air it turns pale and blue
    float al = smoothstep(0.05, 0.34, g) * 0.62 + 0.38 * smoothstep(0.45, 1.05, g); al = clamp(al, 0.0, 1.0) * mix(0.55, 1.0, uAir) * smoothstep(0.0, 1.5, vNear); if (al < 0.006) discard;
    gl_FragColor = vec4(c, al);
    #include <colorspace_fragment>
  }`;

export class JetTail {
  constructor() {
    this.group = new THREE.Group(); this.open = 0.8; this.was = -1; this.big = 0; this.pow = 0;
    // The petals and, half a step round and a little deeper, the plates that close the gaps between them. One surface outside, one inside.
    const rows = ROWS + 1, one = rows * (COLS + 1), idx = [], lip = [], count = 2 * N * one, side = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage)); return g; };
    for (let k = 0; k < 2 * N; k++) for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { const a = k * one + i * (COLS + 1) + j, b = a + 1, c = a + COLS + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    for (let i = 0; i < idx.length; i += 3) lip.push(idx[i], idx[i + 2], idx[i + 1]);
    const outer = this.outer = side(), inner = this.inner = side(); outer.setIndex(idx); inner.setIndex(lip); const C = new Float32Array(count * 3), S = new Float32Array(count), c = new THREE.Color();
    for (let k = 0; k < 2 * N; k++) for (let i = 0; i < rows; i++) for (let j = 0; j <= COLS; j++) { const o = k * one + i * (COLS + 1) + j, s = i / ROWS, e = Math.abs(j / COLS * 2 - 1), seal = k >= N; steel(clamp(s + (((k * 7) % 5) - 2) * 0.018, 0, 1), c).multiplyScalar((seal ? 0.62 : 1) * (1 - 0.16 * e * e) * (0.95 + 0.025 * ((k * 3) % 5))); C[3 * o] = c.r; C[3 * o + 1] = c.g; C[3 * o + 2] = c.b; S[o] = 0.5 + 0.5 * s; }
    outer.setAttribute('color', new THREE.BufferAttribute(C, 3)); inner.setAttribute('aS', new THREE.BufferAttribute(S, 1));
    this.u = { uHeat: { value: 0 }, uT: { value: 0 }, uFan: { value: 0 } }; const hot = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: IN_V, fragmentShader: IN_F, side: THREE.DoubleSide });
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide }), petals = new THREE.Mesh(outer, metal), inside = new THREE.Mesh(inner, hot); petals.castShadow = true;
    // The collar they are hinged on: two rings and a groove, and the bolts of the hinges.
    const V2 = l => l.map(([r, x]) => new THREE.Vector2(r, x)), collar = new THREE.LatheGeometry(V2([[0.385, 4.52], [0.420, 4.54], [0.434, 4.58], [0.434, 4.645], [0.420, 4.655], [0.420, 4.672], [0.432, 4.682], [0.432, 4.735], [0.418, 4.755], [0.400, 4.75]]), 48).rotateZ(Math.PI / 2), k = new Float32Array(collar.attributes.position.count * 3); c.set('#b4bac0'); for (let i = 0; i < k.length; i += 3) k.set([c.r, c.g, c.b], i); collar.setAttribute('color', new THREE.BufferAttribute(k, 3));
    const ring = new THREE.Mesh(collar, metal); ring.castShadow = true; const bolt = new THREE.CylinderGeometry(0.016, 0.016, 0.085, 6), bolts = new THREE.InstancedMesh(bolt, new THREE.MeshStandardMaterial({ color: '#6d7580', roughness: 0.5 }), N), O = new THREE.Object3D(); for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * 2 * Math.PI; O.position.set(-4.712, Math.cos(a) * 0.438, Math.sin(a) * 0.438); O.rotation.set(a, 0, 0); O.rotateX(Math.PI / 2); O.updateMatrix(); bolts.setMatrixAt(i, O.matrix); }
    // The pipe behind them, and the turbine's fire at its end. The hub and its vanes are part of the model (tools/build_jet.py) and stand dark in front of it.
    const pipe = new THREE.CylinderGeometry(0.384, 0.384, 0.76, 40, 6, true).rotateZ(Math.PI / 2).translate(-4.37, 0, 0), pa = pipe.attributes.position, ps = new Float32Array(pa.count); for (let i = 0; i < pa.count; i++) ps[i] = 0.5 * clamp((-3.99 - pa.getX(i)) / 0.76, 0, 1); pipe.setAttribute('aS', new THREE.BufferAttribute(ps, 1));
    const disc = new THREE.CircleGeometry(0.39, 40).rotateY(-Math.PI / 2).translate(-4.13, 0, 0); disc.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(disc.attributes.position.count).fill(-1), 1));
    // The fire.
    this.f = { uLen: { value: 1 }, uR: { value: 0.3 }, uT: { value: 0 }, uPow: { value: 0 }, uBig: { value: 0 }, uAir: { value: 1 } };
    const fire = this.fire = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1).translate(0, -0.5, 0), new THREE.ShaderMaterial({ uniforms: this.f, vertexShader: FIRE_V, fragmentShader: FIRE_F, transparent: true, depthWrite: false })); fire.rotation.z = -Math.PI / 2; fire.frustumCulled = false; fire.renderOrder = 5; fire.visible = false; fire.userData.flame = true;
    this.group.add(petals, inside, ring, bolts, new THREE.Mesh(pipe, hot), new THREE.Mesh(disc, hot), fire); this.shape(this.open);
  }
  // Swings the petals. open: 0 narrow … 1 wide
  shape(open) {
    if (Math.abs(open - this.was) < 0.002) return; this.was = open; const A = this.outer.attributes.position, B = this.inner.attributes.position, r1 = mix(SHUT, WIDE, open), w = 2 * Math.PI / N; let o = 0;
    for (let k = 0; k < 2 * N; k++) for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= COLS; j++, o++) {
      const s = i / ROWS, e = j / COLS * 2 - 1, seal = k >= N, a = ((k % N) + (seal ? 0.5 : 0)) * w + e * w * (seal ? 0.34 : 0.455) * (1 - (seal ? 0 : 0.05 * s)), r = mix(R0, r1, s ** 1.12) + 0.014 * Math.sin(Math.PI * s) - (seal ? 0.013 : 0) - 0.006 * e * e, x = X0 - LONG * s * (1 - 0.055 * e ** 4 * s) * (seal ? 0.96 : 1), y = Math.cos(a), z = Math.sin(a), q = r - (seal ? 0.008 : 0.016 * (1 - 0.6 * s));
      A.setXYZ(o, x, y * r, z * r); B.setXYZ(o, x, y * q, z * q);
    }
    A.needsUpdate = B.needsUpdate = true; this.outer.computeVertexNormals(); this.outer.computeBoundingSphere(); this.inner.computeBoundingSphere();
  }
  // push: 0 … 1, the share of full power · go: 0 … 1, how much is asked of it (in thin air full throttle gives little push, but it still gives its biggest fire) · air: 1 on the ground … 0 none · n: how fast it turns · heat: 0 cold … 1 as hot as it gets · flare: 0 … 1, the moment it catches fire
  set({ push = 0, go = push, air = 1, n = 0, heat = 0, lit = false, flare = 0 }, dt, t) {
    const big = lit ? smooth(0.84, 0.97, go) : 0, ease = r => 1 - Math.exp(-dt * r); this.big += (big - this.big) * ease(4); this.pow += ((lit ? 0.10 + 0.90 * Math.max(push, 0.8 * go) : 0) - this.pow) * ease(lit ? 7 : 12);
    const want = lit || n > 0.25 ? mix(mix(0.72, 0.06, smooth(0.10, 0.70, Math.max(push, go * 0.9))), 0.94, big) : 0.86; this.open += clamp((want - this.open) * ease(5), -dt * 0.9, dt * 0.9);   // hydraulic: never faster than that
    this.shape(clamp(this.open + 0.006 * this.big * Math.sin(t * 61), 0, 1)); const mouth = mix(SHUT, WIDE, this.open), flick = 1 + 0.030 * Math.sin(t * 47) + 0.022 * Math.sin(t * 71 + 1) + 0.018 * Math.sin(t * 23 + 2);
    this.u.uHeat.value = clamp(heat * (0.70 + 0.30 * this.big) + 0.25 * flare, 0, 1) * (0.985 + 0.5 * (flick - 1)); this.u.uT.value = t % 100; this.u.uFan.value += dt * (4 + 60 * n);
    const p = clamp(this.pow + flare * 0.8, 0, 1.2), f = this.f; this.fire.visible = p > 0.13; this.fire.position.x = X0 - LONG * 0.93; f.uT.value = t % 100; f.uAir.value = smooth(0.02, 0.42, air);   // only where there is hardly any air left does it fan out and turn pale
     f.uR.value = mouth * 0.96; f.uBig.value = Math.max(this.big, flare * 0.4) * (0.94 + 1.2 * (flick - 1));
    f.uPow.value = smooth(0.12, 0.62, p) * (0.62 + 0.38 * this.big) * (0.97 + (flick - 1)); f.uLen.value = (0.35 + 1.15 * smooth(0.15, 0.75, p) + 3.3 * this.big + 1.6 * flare) * (1 + (1 - f.uAir.value) * 0.5) * flick;
  }
}
