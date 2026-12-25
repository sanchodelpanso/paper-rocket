// Everything airy in the lessons: air, smoke, gas, sparks. Thousands of particles that live on the graphics chip and feel a
// wind given as a piece of shader code, drawn as brush strokes. In the painted look they go on top of the finished picture
// (crisp, not through the brush filter) and test the depth of the solid world themselves; in the classic look they are part of the scene.
//
//   Overlay  holds what is drawn, in a frame of its own (the garage's), and knows how to draw it in either look
//   Flecks   air: loose strokes that drift with the wind and are born again upwind
//   Smoke    smoke lines from nozzles, as in a real smoke tunnel: each line joins the puffs that left its nozzle one after another
//   Grains   a few thousand particles whose places are worked out in JavaScript (the gas in the engine)
//   Wash     lets such particles flow together into one painted body with a clear edge: gas as a wash of colour, fire in flat tones
//
// The wind: GLSL `vec4 wind(vec3 p)`, p in the overlay's frame (metres); xyz: velocity in metres a second, w: push, the pressure
// against calm air (1: stopped air presses hardest, 0: calm, negative: thin fast air), +10 where the air is muddled (a stall's wake).
import * as THREE from 'three';
import { gate } from '../view/gate.js';

const rgb = h => { const n = new THREE.Color(h).getHex(); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };   // a colour as it shows on screen
export const PUSH_GLSL = /* glsl */`
  vec3 pushCol(float p) {   // squeezed air is warm, thin fast air is blue: the same everywhere in the game
    vec3 calm = vec3(0.92, 0.965, 0.97), warm = vec3(1.0, 0.50, 0.33), thin = vec3(0.22, 0.62, 1.0), deep = vec3(0.16, 0.36, 0.95);
    if (p > 5.0) return vec3(0.80, 0.79, 0.84);
    return p > 0.0 ? mix(calm, warm, smoothstep(0.06, 0.72, p)) : mix(mix(calm, thin, smoothstep(0.08, 0.75, -p)), deep, smoothstep(1.0, 2.6, -p));
  }`;
const RND = /* glsl */`
  vec3 rnd(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v) / 4294967295.0; }`;
const VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
// Puts a point of the overlay's frame on screen (with the world's bend) and pushes it sideways, to the camera's eye, by `w` metres
// but never thinner than `px` pixels; the part that is missing is taken from the strength of the colour.
const RIBBON = /* glsl */`
  uniform vec2 uRes; uniform float uPx;
  float thin;
  void ribbon(vec3 P, vec3 T, float side, float w) {
    vec3 transformed = P;
    #include <project_vertex>
    vec3 t = (modelViewMatrix * vec4(T, 0.0)).xyz, n = cross(t, mvPosition.xyz); float l = length(n); n = l > 1e-7 ? n / l : vec3(0.0, 1.0, 0.0);
    float m = -mvPosition.z / (projectionMatrix[1][1] * uRes.y * 0.5) * uPx; thin = min(1.0, w / m); w = max(w, m);   // m: metres of uPx pixels
    mvPosition.xyz += n * side * w; gl_Position = projectionMatrix * mvPosition;
  }`;
const SEEN = /* glsl */`
  uniform highp sampler2D tDepth; uniform float uOver; uniform vec2 uZ, uOff;
  float eyeZ(float d) { return uZ.x * uZ.y / (uZ.y - d * (uZ.y - uZ.x)); }
  float seen() {   // 0 behind the solid world, fading out softly where it touches it
    if (uOver < 0.5) return 1.0;
    float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy - uOff), 0).r; return clamp((eyeZ(d) - eyeZ(gl_FragCoord.z)) / 0.05 + 0.6, 0.0, 1.0);
  }
  vec4 shown(vec3 c, float a) { return vec4(uOver > 0.5 ? c : pow(c, vec3(2.2)), a); }`;

export class Overlay {
  // own: they belong to a second scene (looks.overlay, with this Overlay in its list), not to the main picture
  constructor(renderer, looks, scene, matrix, { own = false } = {}) {
    this.own = own; this.renderer = renderer; this.looks = looks; this.world = scene; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.root.matrix.copy(matrix); this.items = new Set(); this.home = null;
    this.u = { tDepth: { value: null }, uOver: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uZ: { value: new THREE.Vector2(0.1, 100) }, uOff: { value: new THREE.Vector2() } };
    this.draw = (r, camera, q) => { if (!this.items.size || !this.root.visible) return; this.u.tDepth.value = q.depth; this.u.uOff.value.set(q.x || 0, q.y || 0); this.u.uRes.value.set(q.width, q.height); this.u.uZ.value.set(camera.near, camera.far); const a = r.autoClear; r.autoClear = false; gate.through(() => { for (const x of this.items) x.before?.(r, camera, q); r.render(this.scene, camera); }); r.autoClear = a; };
    const g = this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); g.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(g); this.qc = new THREE.Camera();
    // A phone may take the graphics away while the game is in the background, and give them back empty: what lives in textures (air, smoke, gas) then starts afresh.
    this.solvers = new Set(); this.back = () => { for (const x of this.items) x.reset?.(); for (const s of this.solvers) s.fresh = true; }; renderer.domElement.addEventListener('webglcontextrestored', this.back);
  }
  add(x) { this.items.add(x); this.root.add(x.mesh); if (x.before) x.mesh.visible = this.u.uOver.value > 0; return x; }
  remove(x) { this.items.delete(x); this.root.remove(x.mesh); x.dispose(); }
  // Before each frame is drawn: follow the look that is on.
  settle(size = null) {   // size: { w, h } in pixels, of a window
    const over = this.looks.name === 'anime' && !!this.looks.anime, home = over ? this.scene : this.world;
    if (this.home !== home) { this.root.removeFromParent(); home.add(this.root); this.home = home; this.u.uOver.value = over ? 1 : 0; for (const x of this.items) { x.mesh.material.depthTest = !over; if (x.before) x.mesh.visible = over; } }
    if (over) { if (!this.own) this.looks.anime.over.add(this.draw); this.root.updateMatrixWorld(true); } else if (size) this.u.uRes.value.set(size.w, size.h); else this.renderer.getDrawingBufferSize(this.u.uRes.value);
  }
  material(vertexShader, fragmentShader, uniforms, extra = {}) {
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, depthTest: !this.u.uOver.value, side: THREE.DoubleSide, toneMapped: false, uniforms: { ...this.u, ...uniforms }, vertexShader: vertexShader.replace('/*ribbon*/', RIBBON), fragmentShader: `precision highp float; out vec4 col;\n${SEEN}\n${PUSH_GLSL}\n${fragmentShader}`, ...extra });
  }
  // Are the shaders of a simulation ready? Until then it does not begin (view/gate.js). list: [material, a target it will draw into], …
  able(list) { const n = gate.left; gate.through(() => { for (const [m, t] of list) this.run(m, t); }); return gate.left === n; }
  // Run a shader over a texture (one step of the particles).
  run(material, target, view = null) {
    const r = this.renderer, a = r.autoClear, t = r.getRenderTarget(), s = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; this.quad.material = material;
    if (view) target.viewport.set(...view); r.setRenderTarget(target); r.render(this.qs, this.qc); r.setRenderTarget(t); r.autoClear = a; r.shadowMap.autoUpdate = s;
  }
  dispose() { this.renderer.domElement.removeEventListener('webglcontextrestored', this.back); for (const x of [...this.items]) this.remove(x); this.root.removeFromParent(); this.looks.anime?.over.delete(this.draw); this.quad.geometry.dispose(); }
}
const target = (w, h, count = 1) => new THREE.WebGLRenderTarget(w, h, { count, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });

// ---------- Air ----------
// glsl: wind(), and optionally keep(p) (pushes a particle out of solid things) · born: GLSL body for `vec3 born(vec3 r, bool first)`: a
// place for random numbers r; first: anywhere in the air, else upwind · gone: GLSL condition on p · size: [across, down] of the particle texture
export class Flecks {
  constructor(fx, { glsl, uniforms = {}, born, gone, size = [64, 48], life = 9, len = 0.02, width = 0.011, alpha = 0.8, tint = null, px = 1.1, keep = false }) {
    const [W, H] = size, K = this.K = 6; this.fx = fx; this.size = size; this.len = len; this.a = target(W, H, 2); this.b = target(W, H, 2); this.trail = target(W, H * K); this.head = 0; this.acc = 0; this.frame = 1; this.fresh = true; this.speed = 1;
    const u = this.u = { ...uniforms, tPos: { value: null }, uDt: { value: 0 }, uFrame: { value: 0 }, uReset: { value: 1 }, uLife: { value: life } };
    this.step = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: u, vertexShader: VERT, fragmentShader: `precision highp float; precision highp int; precision highp sampler2D;
      layout(location = 0) out vec4 oPos; layout(location = 1) out vec4 oInfo; uniform sampler2D tPos; uniform float uDt, uReset, uLife; uniform uint uFrame;
      ${RND}\n${glsl}
      vec3 born(vec3 r, bool first) { ${born} }
      void main() {
        ivec2 c = ivec2(gl_FragCoord.xy); vec4 q = texelFetch(tPos, c, 0); vec3 r = rnd(uvec3(c, uFrame)), own = rnd(uvec3(c, 7u)); vec3 p = q.xyz; float t = q.w; vec4 v;
        if (uReset > 0.5) { p = born(r, true); t = 0.0; v = wind(p); }
        else if (t > uLife * (0.6 + 0.8 * own.x) || (${gone}) || !(abs(p.x) < 1e3)) { p = born(r, false); t = 0.0; v = wind(p); }
        else { v = wind(p); v = wind(p + v.xyz * uDt * 0.5); p += v.xyz * uDt; ${keep ? 'p = keep(p);' : ''} t += uDt; }
        oPos = vec4(p, t); oInfo = vec4(v.w, length(v.xyz), own.y, own.z);
      }` });
    this.copy = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { tPos: u.tPos, uAt: { value: 0 }, uH: { value: H } }, vertexShader: VERT, fragmentShader: 'precision highp float; precision highp sampler2D; out vec4 o; uniform sampler2D tPos; uniform int uAt, uH; void main() { o = texelFetch(tPos, ivec2(gl_FragCoord.xy) - ivec2(0, uAt * uH), 0); }' });
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = []; for (let i = 0; i <= K; i++) v.push(i, -1, 0, i, 1, 0); for (let i = 0; i < K; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.instanceCount = W * H;
    this.d = { tPos: { value: null }, tInfo: { value: null }, tTrail: { value: this.trail.texture }, uHead: { value: 0 }, uWidth: { value: width }, uAlpha: { value: alpha }, uPx: { value: px }, uTint: { value: new THREE.Vector4(...rgb(tint || '#ffffff'), tint ? 1 : 0) }, uShare: { value: 1 } };
    this.mesh = new THREE.Mesh(g, fx.material(`precision highp sampler2D; uniform sampler2D tPos, tInfo, tTrail; uniform int uHead; uniform float uWidth, uShare; out vec4 vI; out vec2 vS; /*ribbon*/
      vec4 at(ivec2 c, int i) { return i == 0 ? texelFetch(tPos, c, 0) : texelFetch(tTrail, ivec2(c.x, c.y + ((uHead - i + ${2 * K}) % ${K}) * ${H}), 0); }
      void main() {
        ivec2 c = ivec2(gl_InstanceID % ${W}, gl_InstanceID / ${W}); int n = int(position.x + 0.5); vec4 now = at(c, 0), P = now, A = now, B = now; vI = texelFetch(tInfo, c, 0);
        for (int i = 1; i <= ${K}; i++) { vec4 q = at(c, i); if (q.w > now.w || q.w > B.w) break; if (i <= n) { A = P; P = q; B = q; } else if (i == n + 1) B = q; }   // older places of this life only
        vec3 T = A.xyz - B.xyz; if (dot(T, T) < 1e-9) T = vec3(1.0, 0.0, 0.0); float s = position.x / ${K}.0;
        ribbon(P.xyz, T, position.y, uWidth * (0.7 + 0.6 * vI.z) * (1.0 - 0.75 * s) * smoothstep(-0.35, 0.12, s)); vS = vec2(s, position.y); vI.w = thin * smoothstep(0.0, 0.25, now.w) * step(vI.w, uShare);
        if (vI.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`, `in vec4 vI; in vec2 vS; uniform float uAlpha; uniform vec4 uTint;
      void main() { float e = 1.0 - smoothstep(0.45, 1.0, abs(vS.y)), a = uAlpha * vI.w * e * (1.0 - vS.x * vS.x) * seen(); if (a < 0.004) discard; vec3 c = mix(pushCol(vI.x), uTint.rgb, uTint.a); col = shown(mix(c, vec3(1.0), 0.35 * (1.0 - vS.x) * (1.0 - abs(vS.y))), a); }`, this.d));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  reset() { this.fresh = true; }
  update(dt) {
    if (dt <= 0 && !this.fresh || !(this.able ||= this.fx.able([[this.step, this.b], [this.copy, this.trail]]))) return; const u = this.u, fx = this.fx; let left = Math.min(dt, 0.1); const n = Math.max(1, Math.ceil(left / 0.02));
    for (let k = 0; k < n; k++) {
      u.uDt.value = left / n; u.uFrame.value = this.frame = (this.frame + 1) >>> 0; u.uReset.value = this.fresh ? 1 : 0; u.tPos.value = this.a.textures[0]; fx.run(this.step, this.b); const t = this.a; this.a = this.b; this.b = t;
      this.acc += left / n; if (this.fresh || this.acc > this.len) { this.acc = this.fresh ? 0 : Math.min(this.acc - this.len, this.len); const all = this.fresh ? this.K : 1; for (let i = 0; i < all; i++) { u.tPos.value = this.a.textures[0]; this.copy.uniforms.uAt.value = this.head; fx.run(this.copy, this.trail, [0, this.head * this.size[1], this.size[0], this.size[1]]); this.head = (this.head + 1) % this.K; } }
      this.fresh = false;
    }
    this.d.tPos.value = this.a.textures[0]; this.d.tInfo.value = this.a.textures[1]; this.d.uHead.value = this.head;
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.trail.dispose(); this.step.dispose(); this.copy.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---------- Smoke lines ----------
// from: [Vector3] nozzles · every: seconds between two puffs · points: puffs a line can have
export class Smoke {
  constructor(fx, { glsl, uniforms = {}, from, points = 224, every = 1 / 60, width = 0.02, grow = 0.02, alpha = 0.85, keep = false, tint = '#ffffff', colour = 1 }) {
    const W = points, H = from.length; this.fx = fx; this.W = W; this.H = H; this.every = every; this.a = target(W, H, 2); this.b = target(W, H, 2); this.head = 0; this.acc = 0; this.fresh = true; this.from = from; this.on = true;
    const u = this.u = { ...uniforms, tPos: { value: null }, uDt: { value: 0 }, uFrom: { value: from }, uHead: { value: 0 }, uNew: { value: 0 }, uEvery: { value: every }, uAcc: { value: 0 }, uReset: { value: 1 } };
    this.step = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: u, vertexShader: VERT, fragmentShader: `precision highp float; precision highp int; precision highp sampler2D;
      layout(location = 0) out vec4 oPos; layout(location = 1) out vec4 oInfo; uniform sampler2D tPos; uniform float uDt, uReset, uEvery, uAcc; uniform int uHead, uNew; uniform vec3 uFrom[${H}];
      ${glsl}
      void main() {
        ivec2 c = ivec2(gl_FragCoord.xy); vec4 q = texelFetch(tPos, c, 0); vec3 p = q.xyz; float t = q.w; vec4 v = vec4(0.0); int k = (uHead - c.x + ${W}) % ${W};   // k: 0 the newest puff
        if (uReset > 0.5) { oPos = vec4(uFrom[c.y], -1.0); oInfo = vec4(0.0); return; }
        if (k < abs(uNew)) { float a = uAcc + float(k) * uEvery; v = wind(uFrom[c.y]); p = uFrom[c.y] + v.xyz * a; t = uNew < 0 ? -1.0 : a; }   // uNew < 0: the smoke is off, empty places
        else if (t >= 0.0) { v = wind(p); v = wind(p + v.xyz * uDt * 0.5); p += v.xyz * uDt; ${keep ? 'p = keep(p);' : ''} t += uDt * (v.w > 5.0 ? 2.6 : 1.0); }   // muddled air smears it out sooner
        oPos = vec4(p, t); oInfo = vec4(v.w, length(v.xyz), 0.0, 0.0);
      }` });
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = []; for (let i = 0; i < W; i++) v.push(i, -1, 0, i, 1, 0); for (let i = 0; i < W - 1; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.instanceCount = H;
    this.d = { tPos: { value: null }, tInfo: { value: null }, uHead: { value: 0 }, uWidth: { value: width }, uGrow: { value: grow }, uAlpha: { value: alpha }, uPx: { value: 1.2 }, uFrom: u.uFrom, uGap: { value: every }, uAge: { value: every * W }, uTint: { value: new THREE.Vector3(...rgb(tint)) }, uColour: { value: colour } };
    this.mesh = new THREE.Mesh(g, fx.material(`precision highp sampler2D; uniform sampler2D tPos, tInfo; uniform int uHead; uniform float uWidth, uGrow, uGap, uAge; uniform vec3 uFrom[${H}]; out vec4 vI; out vec2 vS; /*ribbon*/
      vec4 at(int i) { return i < 0 ? vec4(uFrom[gl_InstanceID], 0.0) : texelFetch(tPos, ivec2((uHead - i + ${2 * W}) % ${W}, gl_InstanceID), 0); }
      void main() {
        int i = int(position.x + 0.5) - 1; vec4 P = at(i), A = at(max(i - 1, -1)), B = i + 1 < ${W - 1} ? at(i + 1) : P, A2 = at(max(i - 2, -1)), B2 = i + 2 < ${W - 1} ? at(i + 2) : B; vI = i < 0 ? vec4(0.0, 1.0, 0.0, 0.0) : texelFetch(tInfo, ivec2((uHead - i + ${2 * W}) % ${W}, gl_InstanceID), 0);
        bool dead = P.w < 0.0; if (B.w < 0.0) B = P; if (A.w < 0.0) A = P; if (B2.w < 0.0) B2 = B; if (A2.w < 0.0) A2 = A; vec3 T = A.xyz - B.xyz; float bent = dot(normalize(A.xyz - P.xyz + 1e-6), normalize(P.xyz - B.xyz + 1e-6));
        if (i > 1) P.xyz = (A2.xyz + 4.0 * A.xyz + 6.0 * P.xyz + 4.0 * B.xyz + B2.xyz) / 16.0; /* drawn a little smoother than it is */ float d = length(T), go = max(A.w > B.w ? 0.0 : B.w - A.w, uGap) * max(vI.y, 0.4), s = d / max(go, 1e-4); if (d < 1e-5) T = vec3(1.0, 0.0, 0.0);
        ribbon(P.xyz, T, position.y, uWidth + uGrow * sqrt(max(P.w, 0.0))); vS = vec2(position.x / ${W - 1}.0, position.y);
        vI.w = dead ? 0.0 : thin * (1.0 - smoothstep(0.55, 1.0, P.w / uAge)) * clamp(2.2 / max(s, 1.0) - 0.35, 0.0, 1.0) * smoothstep(-0.2, 0.75, bent) * (vI.x > 5.0 ? 0.6 : 1.0);   // torn apart or crumpled: gone
      }`, `in vec4 vI; in vec2 vS; uniform float uAlpha, uColour; uniform vec3 uTint;
      void main() { float s = abs(vS.y), a = uAlpha * vI.w * (1.0 - smoothstep(0.35, 1.0, s)) * seen(); if (a < 0.004) discard; vec3 c = mix(uTint, pushCol(vI.x) * uTint, uColour); col = shown(mix(c, vec3(1.0), 0.4 * (1.0 - smoothstep(0.0, 0.5, s))), a); }`, this.d));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  reset() { this.fresh = true; }
  update(dt) {
    if (dt <= 0 && !this.fresh || !(this.able ||= this.fx.able([[this.step, this.b]]))) return; const u = this.u, fx = this.fx, left = Math.min(dt, 0.1), n = Math.max(1, Math.ceil(left / 0.02));
    for (let k = 0; k < n; k++) {
      const h = left / n; u.uDt.value = h; this.acc += h; let born = 0; while (this.acc >= this.every && born < 8) { this.acc -= this.every; born++; } this.head = (this.head + born) % this.W;
      u.uHead.value = this.head; u.uNew.value = this.on ? born : -born; u.uAcc.value = this.acc; u.uReset.value = this.fresh ? 1 : 0; u.tPos.value = this.a.textures[0]; fx.run(this.step, this.b); const t = this.a; this.a = this.b; this.b = t; this.fresh = false;
    }
    this.d.tPos.value = this.a.textures[0]; this.d.tInfo.value = this.a.textures[1]; this.d.uHead.value = this.head;
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.step.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---------- Particles that JavaScript moves ----------
// Strokes that face the camera and stretch along their speed on the screen. Fill `p` (place, size), `v` (speed in metres a second, glow: 1 = lit
// from inside) and `c` (display colour, strength) for 0 … n−1, set `count`, call `sync()`.
export class Grains {
  constructor(fx, { max = 3000, stretch = 0.02, px = 1.2, order = 3, add = false, soft = 0.35, shine = 1 } = {}) {
    this.max = max; this.p = new Float32Array(max * 4); this.v = new Float32Array(max * 4); this.c = new Float32Array(max * 4); this.count = 0;
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['aP', 'aV', 'aC'].map((n, i) => { const a = new THREE.InstancedBufferAttribute([this.p, this.v, this.c][i], 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    this.d = { uStretch: { value: stretch }, uPx: { value: px }, uSoft: { value: soft }, uShine: { value: shine } };
    this.mesh = new THREE.Mesh(g, fx.material(`in vec4 aP, aV, aC; uniform vec2 uRes; uniform float uStretch, uPx; out vec4 vC; out vec3 vS; out float vG;
      void main() {
        vec3 transformed = aP.xyz;
        #include <project_vertex>
        vec3 v = (modelViewMatrix * vec4(aV.xyz, 0.0)).xyz * uStretch; float m = -mvPosition.z / (projectionMatrix[1][1] * uRes.y * 0.5) * uPx, r = max(aP.w, m), l = length(v.xy); vec2 t = l > 1e-5 ? v.xy / l : vec2(1.0, 0.0);
        float k = min(l * 0.5, 6.0 * r); mvPosition.xy += t * position.x * (r + k) + vec2(-t.y, t.x) * position.y * r; mvPosition.z += r; gl_Position = projectionMatrix * mvPosition;
        vC = aC; vC.a *= min(1.0, aP.w / m); vS = vec3(position.x * (1.0 + k / r), position.y, k / r); vG = aV.w; if (vC.a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`, `in vec4 vC; in vec3 vS; in float vG; uniform float uSoft, uShine;
      void main() { float d = length(vec2(max(abs(vS.x) - vS.z, 0.0), vS.y)), a = vC.a * (1.0 - smoothstep(1.0 - uSoft, 1.0, d)) * seen(); if (a < 0.004) discard; vec3 c = mix(vC.rgb, vec3(1.0), (1.0 - smoothstep(0.0, 0.62, length(vec2(vS.x * 0.7 + 0.22, vS.y - 0.25)))) * mix(0.45, 0.9, vG) * uShine); c = mix(c, min(vec3(1.0), c * 1.12 + 0.10), step(0.5, vG)); col = shown(c, a); }`, this.d, add ? { blending: THREE.AdditiveBlending } : {}));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  set(i, x, y, z, s, vx, vy, vz, r, g, b, a = 1, glow = 0) { const j = i * 4, { p, v, c } = this; p[j] = x; p[j + 1] = y; p[j + 2] = z; p[j + 3] = s; v[j] = vx; v[j + 1] = vy; v[j + 2] = vz; v[j + 3] = glow; c[j] = r; c[j + 1] = g; c[j + 2] = b; c[j + 3] = a; }
  sync() { this.g.instanceCount = this.count; for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * 4); a.needsUpdate = true; } }
  update() {}
  dispose() { this.g.dispose(); this.mesh.material.dispose(); }
}

// ---------- A painted body for grains ----------
// Every grain is spread into a soft blot; where enough of them overlap there is colour, with an edge as crisp as a brush's. Painted look only.
// blot: how big a blot is (metres, or GLSL from aP.w) · weight: GLSL, how much a grain counts (vC: its colour and strength, vG: its glow) ·
// tone: GLSL body of `vec4 tone(vec4 s, vec2 uv)`: s.rgb the mean colour, s.a how much is there → display colour and strength
export class Wash {
  constructor(fx, grains, { blot = 0.05, weight = 'vC.a', tone = 'return vec4(s.rgb, 0.6 * smoothstep(0.5, 0.8, s.a));', order = 0, scale = 0.5, uniforms = {} } = {}) {
    this.fx = fx; this.scale = scale; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); ['aP', 'aV', 'aC'].forEach((n, i) => g.setAttribute(n, grains.at[i])); this.grains = grains;
    this.d = { uBlot: { value: blot }, uHalf: { value: scale } };
    const m = fx.material(`in vec4 aP, aV, aC; uniform float uBlot; out vec4 vC; out vec2 vS; out float vG;
      void main() { vec3 transformed = aP.xyz;
        #include <project_vertex>
        mvPosition.xy += position.xy * uBlot; gl_Position = projectionMatrix * mvPosition; vC = aC; vG = aV.w; vS = position.xy; if (aC.a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      `in vec4 vC; in vec2 vS; in float vG; uniform float uHalf;
      void main() { float d = 1.0 - dot(vS, vS); if (d <= 0.0) discard; float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy / uHalf), 0).r; if (eyeZ(z) < eyeZ(gl_FragCoord.z) - 0.003) discard; float w = d * d * (${weight}); col = vec4(vC.rgb * w, w); }`, this.d, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false });
    this.blots = new THREE.Mesh(g, m); this.blots.frustumCulled = false; this.blots.matrixAutoUpdate = false; this.pass = new THREE.Scene(); this.pass.matrixWorldAutoUpdate = false; this.pass.add(this.blots);
    this.e = { tSum: { value: this.rt.texture }, uTexel: { value: new THREE.Vector2() }, uT: { value: 0 }, ...uniforms };
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), fx.material('out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', `in vec2 vUv; uniform sampler2D tSum; uniform vec2 uTexel; uniform float uT;
      float wob(vec2 p) { return sin(p.x * 1.7 + sin(p.y * 2.3 + uT)) * sin(p.y * 1.9 + sin(p.x * 1.3 - uT * 0.7)); }
      vec4 tone(vec4 s, vec2 uv) { ${tone} }
      void main() { vec4 s = texture(tSum, vUv); if (s.a < 0.01) discard; col = tone(vec4(s.rgb / s.a, s.a), vUv); if (col.a < 0.004) discard; }`, this.e)); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  before(r, camera, q) {
    const w = Math.max(4, Math.round(q.width * this.scale)), h = Math.max(4, Math.round(q.height * this.scale)); if (this.rt.width !== w || this.rt.height !== h) { this.rt.setSize(w, h); this.e.uTexel.value.set(1 / w, 1 / h); }
    this.g.instanceCount = this.grains.count; this.blots.matrixWorld.copy(this.fx.root.matrixWorld); const t = r.getRenderTarget(), a = r.getClearAlpha(), c = r.getClearColor(this.cc ||= new THREE.Color()).clone(); r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(true, false, false); r.render(this.pass, camera); r.setRenderTarget(t); r.setClearColor(c, a);
  }
  update(dt) { this.e.uT.value += dt; }
  dispose() { this.rt.dispose(); this.g.dispose(); this.blots.material.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
