// Draws the clouds of volume.js: one ray per pixel walks through the cloud layer, front to back, and adds up light and cover.
// Three steps:
//   MARCH    a ray for every second or third pixel of the screen, each starting at a slightly different place every frame
//   SETTLE   blends the new picture into the last ones (moved to where they belong now), which irons out the grain
//   JOIN     lays the clouds over the painted world at full size, keeping the edges of near things clean
// A ray is walked in the world, not on the screen, so nothing about a cloud depends on how the camera is turned.
import * as THREE from 'three';
import { R } from '../sim/planet.js';
import { LOOK_R } from '../view/bend.js';
import { PAINT, paintUniforms, frame } from './glsl.js';
import { air, clouds as dials } from './palette.js';
import { VOLUME } from './volume.js';

const LINES = 1000, KEEP = 0.90;   // height of the marched picture at most half-size displays (a dial: lines); how much of the last pictures stays
const BEND = 0.5 * (1 / LOOK_R - 1 / R);   // the ground is drawn rounder than it is (view/bend.js); clouds have to sink with it
const VERT = 'varying vec2 vS; void main() { vS = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */`uniform highp sampler2D tDepth; uniform vec4 uNear;   // near, far, one pixel of the full picture
  float away(float D) { return uNear.x * uNear.y / (uNear.y - D * (uNear.y - uNear.x)); }`;

const MARCH = /* glsl */`
  layout(location = 1) out highp vec4 oFar;
  varying vec2 vS;
  #include <common>
  ${PAINT}
  ${VOLUME}
  ${DEPTH}
  uniform mat4 uInvProj, uCamWorld; uniform vec3 uToSun, uCloudLit, uCloudMid, uCloudShade, uMove; uniform float uFade, uJit, uBendK, uPix, uLumps, uFine, uSharp, uThick, uReach, uDark, uTop, uTall; uniform vec4 uGloom; float gDark = 0.0;   // gDark: how much of a thunderhead the cloud at this place is: only those of the storm itself (uGloom: its middle and how far it reaches), not the fair ones beside it
  uniform vec3 uStormDeep, uStormMid, uStormPale, uStormGlow; uniform float uStormThick, uStormSoft; uniform vec4 uFlash[4];
  // How much light goes on in the direction it came (g > 0) or is thrown back (g < 0), after Henyey and Greenstein: clouds do both.
  float hg(float mu, float g) { float g2 = g * g; return (1.0 - g2) / max(12.5663706 * pow(max(1.0 + g2 - 2.0 * g * mu, 0.001), 1.5), 1e-4); }
  float dualHG(float mu) { return mix(hg(mu, -0.25), hg(mu, 0.72), 0.72); }
  // Metres to go until height H, for a ray at height h that climbs m a metre and curves away from the ground by c.
  float upTo(float dh, float m, float c) { return (-m + sqrt(max(m * m + 4.0 * c * dh, 0.0))) / (2.0 * c); }
  // How many metres of cloud the lumps eat away here. A thunderhead has bigger lumps, and a smooth heavy foot.
  float eaten(vec3 p, vec3 pu, float h, float t, float lod, bool all, out float crease) {
    float baseK = gDark * (1.0 - smoothstep(H0 + 10.0, H0 + 0.25 * uTall, h));
    vec3 sp = p;
    float wide = mix(1.0, sqrt(uTall / 540.0), gDark), big = (1.0 + 0.55 * gDark) * wide, bite = 1.0 - 0.22 * baseK;
    vec4 n = textureLod(tNoise, (sp + uMove) / (250.0 * big), lod); float a = clamp((0.90 - n.r) * 1.75, 0.0, 1.0);
    float e = uLumps * bite * a + (n.g - 0.5) * 8.0; crease = a;
    if (t < 1300.0) { vec4 q = textureLod(tNoise, (sp + uMove * 1.7) / ((71.0 + 18.0 * gDark) * wide) + 0.37, lod + 1.0); float k = 1.0 - smoothstep(700.0, 1300.0, t), b = clamp((0.88 - q.r) * 1.8, 0.0, 1.0); e += uFine * (1.0 - 0.10 * gDark) * b * k; crease = mix(crease, mix(crease * 0.55 + 0.45 * b, crease * 0.80 + 0.20 * b, gDark), k); }
    if (all && t < 420.0) { float k = 1.0 - smoothstep(160.0, 420.0, t), b = clamp((0.88 - textureLod(tNoise, (sp + uMove * 2.6) / 23.0 + 0.71, lod + 0.8).r) * 1.8, 0.0, 1.0); e += uFine * 0.36 * b * k; crease = mix(crease, crease * 0.75 + 0.25 * b, k); }
    return e;
  }
  float depthIn(vec2 s, float e) { return s.x - max(s.y + 6.0, 0.0) * 1.25 + 5.0 * exp(-(s.y + 11.0) * (s.y + 11.0) / 50.0) - e; }   // metres inside what is left; a hole pushes a rim up around itself
  void main() {
    vec4 v = uInvProj * vec4(vS * 2.0 - 1.0, 1.0, 1.0); v.xyz = normalize(v.xyz); vec3 rw = normalize(mat3(uCamWorld) * v.xyz);
    vec2 q = uNear.zw * 0.5; float D = max(max(texture(tDepth, vS + q).r, texture(tDepth, vS - q).r), max(texture(tDepth, vS + vec2(q.x, -q.y)).r, texture(tDepth, vS + vec2(-q.x, q.y)).r));
    float seen = D >= 1.0 ? 1e5 : away(D) / max(-v.z, 0.05), end = min(seen, uReach * 1.25);
    vec3 ro = cloudSpin(uCam), rd = cloudSpin(rw), up = normalize(ro), sunAt = cloudSpin(uSun), C = vec3(0.0); float mu = dot(rd, up), B = uBendK * (1.0 - mu * mu), T = 1.0, sum = 0.0, wsum = 0.0, t = 0.0;
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uJit), cosS = dot(rd, uToSun), toward = max(cosS, 0.0), silver = pow(toward, 8.0), phase = dualHG(cosS); bool fresh = true;
    for (int i = 0; i < 96; i++) {
      if (t > end || T < 0.03) break;
      vec3 p = ro + rd * t + up * (B * t * t); float r = length(p), h = r - ER; vec3 pu = p / r; float m = dot(rd + up * (2.0 * B * t), pu), c = B + 0.5 * (1.0 - m * m) / r + 1e-7;
      if (h < H0) { t += upTo(H0 - h, m, c) + 0.4; fresh = true; continue; }
      if (h > uTop) { float dd = m * m - 4.0 * c * (h - uTop); if (m >= 0.0 || dd < 0.0) break; t += 2.0 * (h - uTop) / (-m + sqrt(dd)) + 0.4; fresh = true; continue; }
      if (uDark > 0.0) gDark = uDark * (1.0 - smoothstep(uGloom.w, uGloom.w + 500.0, distance(p, uGloom.xyz)));
      vec3 k = toChart(p); float edge = edgeOf(k.xy); if (edge > 1.0) break; j = fract(j + 0.61803399);
      float lw; int lv = levelIn(k.xy, lw); vec2 s = shapeIn(k, lv, lw); float least = clamp(t * 0.0075, 1.6, 24.0);
      if (fresh) { fresh = false; if (s.x > -least) { t += least * j; continue; } }
      if (s.x < -4.0) { t += max(-s.x * 0.90, least); continue; }                                        // clear air: as far as the next cloud
      float lod = max(log2(t * uPix / 1.95), 0.0) + 0.4, crease, other, dn = depthIn(s, eaten(p, pu, h, t, lod, true, crease));
      if (dn <= 0.0) { t += max(-dn * 0.45, least * (0.6 + 0.8 * j)); continue; }
      float step_ = least * (0.7 + 0.6 * j) * (1.0 + smoothstep(8.0, 24.0, dn)) * (1.0 + 0.5 * gDark), near = smoothstep(4.0, 75.0, t);
      float a = 1.0 - exp(-mix(uThick * mix(0.10, 1.0 + 1.1 * smoothstep(1100.0, 150.0, t), near) * smoothstep(0.0, clamp(t * 0.008, 1.8, uSharp), dn), uStormThick * mix(0.25, 1.0, near) * smoothstep(0.0, uStormSoft * mix(0.17, 1.0, smoothstep(90.0, 1100.0, t)), dn) * mix(3.0, 1.0, smoothstep(90.0, 900.0, t)), gDark) * (1.0 - smoothstep(0.80, 1.0, edge)) * step_);
      // Light: what the sun still sends this deep, also after a few turns inside the cloud, and which way this lump and the whole tower face.
      vec2 g = glowIn(k, lv, lw); float dl = mix(4.5 + t * 0.005, 8.0 + min(t * 0.012, 16.0), gDark); vec3 pl = p + normalize(uToSun + pu * 0.55) * dl; float rl = length(pl);
      float facing = clamp((dn - depthIn(shapeIn(toChart(pl), lv, lw), eaten(pl, pl / rl, rl - ER, t, lod, false, other))) / dl, -1.0, 1.0);
      float eC = dot(pu, sunAt), tw = smoothstep(-0.18, -0.02, eC) * (1.0 - smoothstep(-0.02, 0.12, eC));
      vec3 key, shade; dayLight(eC, key, shade);
      // Painted in tones: white where the sun falls on a head, blue-grey on the sides turned away and under the base, one soft step between. big: how the whole tower faces, not only this lump.
      vec3 L = normalize(uToSun + pu * 0.30); float big = clamp((s.x - shapeIn(toChart(p + L * 30.0), lv, lw).x) / 30.0, -1.0, 1.0), turned = 0.52 * facing + 0.48 * big;
      float ms2 = pow(max(g.x, 1e-4), 0.32), msSun = mix(g.x, ms2, 0.28 + 0.14 * clamp(phase * 0.38, 0.0, 1.0));
      float powder = mix(1.0 - 0.34 * exp(-max(dn, 0.0) * 0.095), 1.0, smoothstep(0.25, 0.85, toward));
      float lump = smoothstep(-0.65, 0.75, facing) * (1.0 - 0.50 * crease), sky = (0.30 + 0.70 * g.y) * (0.22 + 0.78 * lump), sun = msSun * powder * smoothstep(-0.38, 0.62, turned) * (1.0 - 0.34 * crease);
      vec3 half_ = uCloudMid * mix(shade * 1.45, key, 0.80), col = mix(uCloudShade * mix(shade * 1.60, key, 0.45), half_, smoothstep(0.08, 0.60, sky + sun * 0.35 + tw * 0.35 * g.y));
      col = mix(col, mix(half_ * 1.04, uCloudLit * key * 1.06, smoothstep(0.30, 0.66, lump)), smoothstep(0.17, 0.46, sun + tw * 0.22 * g.y));   // even in full sun a head has its softer, cooler side; at twilight the upper tops still catch warm dusk glow
      // Thin edges with the sun behind them shine.
      float edgeThin = exp(-max(dn, 0.0) * 0.075) * (0.28 + 0.72 * ms2);
      float rimGlow = (silver * 0.85 + clamp(phase - 0.10, 0.0, 1.5) * 0.22) * edgeThin * smoothstep(-0.08, 0.16, eC) * (1.0 - 0.35 * crease);
      vec3 rimTint = mix(vec3(1.24, 0.86, 0.54), vec3(0.96, 0.99, 1.06), smoothstep(0.06, 0.38, eC));
      col += key * rimTint * rimGlow * (0.48 - 0.14 * gDark);
      // Thunderheads (view/standing.js). How bright a place would be decides its tone, and the tone its colour: slate, steel, pale blue. Only high up, where the sun reaches, a head is white.
      if (gDark > 0.0) {
        // They are lit like something deep and soft, not like a wall: how much light has found its way in from the sun and from the sky, and how the big round heads turn to it.
        // Small folds only breathe a little. (With every small bump outlined in dark a cloud looks like rock.)
        const vec3 EYE = vec3(0.30, 0.59, 0.11); float hN = clamp((h - H0) / uTall, 0.0, 1.0), wide = sqrt(uTall / 540.0), sunny = max(dot(key, EYE), 0.02);
        float round_ = smoothstep(-0.75, 0.85, facing), tall = smoothstep(-0.55, 0.75, big), inSun = pow(max(g.x, 1e-4), 0.36), inSky = pow(max(g.y, 1e-4), 0.55);
        float close_ = 1.0 - smoothstep(200.0, 900.0, t), tone = inSun * (0.22 + (0.38 + 0.16 * close_) * round_ + (0.40 - 0.16 * close_) * tall) * 0.70 + inSky * (0.50 + 0.50 * round_) * 0.28 + 0.22 * (hN - 0.50) - (0.07 + 0.13 * close_) * crease - 0.07 * close_;
        tone = clamp(tone, 0.0, 1.0) * mix(0.34, 1.0, smoothstep(0.0, 0.62, hN));
        vec3 soft = mix(uStormDeep, uStormMid, smoothstep(0.02, 0.26, tone)); soft = mix(soft, uStormPale, smoothstep(0.22, 0.54, tone)); soft = mix(soft, uCloudLit, smoothstep(0.54, 0.98, tone));
        col = mix(col, soft * mix(key, vec3(sunny), 0.35), gDark) + key * rimTint * rimGlow * 0.40 * gDark;
        for (int n = 0; n < 4; n++) if (uFlash[n].w > 0.0) { float fd = distance(p, uFlash[n].xyz); col = mix(col, uStormGlow * (0.70 + 0.55 * exp(-fd / 60.0)), min(uFlash[n].w * (0.70 * exp(-fd / wide / 80.0) + 0.40 * exp(-fd / wide / 190.0)) * (1.15 - 0.75 * crease), 0.86)); }   // lightning inside: the folds stay dark, so one sees them
      }
      C += col * a * T; sum += t * a * T; wsum += a * T; T *= 1.0 - a; t += step_;
    }
    float far = wsum > 0.0 ? sum / wsum : 6000.0; T = max(T - 0.03, 0.0) / 0.97;
    if (wsum > 0.0) { vec3 w = uCam + rw * far; vec3 add = inAir(vec3(0.0), w, far * 0.42, 300.0); float mul = inAir(vec3(1.0), w, far * 0.42, 300.0).g - add.g; C = C * mul + add * (1.0 - T); }
    gl_FragColor = vec4(C * uFade, mix(1.0, T, uFade)); oFar = vec4(far, min(seen, 6e4), 0.0, 1.0);
  }`;

const SETTLE = /* glsl */`
  layout(location = 1) out highp vec4 oFar;
  varying vec2 vS; uniform sampler2D tNew, tNewFar, tOld, tOldFar; uniform vec2 uPx; uniform mat4 uInvProj, uCamWorld, uWas; uniform float uKeep;
  bool apart(float a, float b) { return min(a, b) < 600.0 && abs(log(max(a, 0.1) / max(b, 0.1))) > 0.7; }
  void main() {
    // Only neighbours that look past the same things count: next to a wing the clouds behind it and the wing itself must not mix.
    ivec2 at = ivec2(gl_FragCoord.xy), top = textureSize(tNew, 0) - 1; vec4 c = texelFetch(tNew, at, 0), m = c, s = c * c; vec2 f = texelFetch(tNewFar, at, 0).rg; float near = c.a < 0.98 ? f.r : 1e5, n = 1.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue; ivec2 q = clamp(at + ivec2(x, y), ivec2(0), top); vec4 k = texelFetch(tNew, q, 0); vec2 g = texelFetch(tNewFar, q, 0).rg; if (k.a < 0.98) near = min(near, g.r); if (apart(g.g, f.g)) continue; m += k; s += k * k; n += 1.0;
    }
    m /= n; s = sqrt(max(s / n - m * m, 0.0)); if (near > 9e4) near = 2500.0;
    vec4 v = uInvProj * vec4(vS * 2.0 - 1.0, 1.0, 1.0), o = uWas * vec4(mat3(uCamWorld) * normalize(v.xyz) * near, 1.0); vec2 p = o.xy / o.w * 0.5 + 0.5;
    float keep = o.w > 0.0 && all(greaterThan(p, vec2(0.0))) && all(lessThan(p, vec2(1.0))) ? uKeep : 0.0;
    if (keep > 0.0) { vec2 g = texture(tOldFar, p).rg; if (apart(g.g, f.g) || f.g < near * 0.7) keep = 0.0; }   // something near stands here now, or stood here a moment ago: start afresh
    if (keep > 0.0) {
      // The old picture, read sharply (a Catmull-Rom curve through its pixels), and kept within what its neighbours show now.
      vec2 w = p / uPx, tc = floor(w - 0.5) + 0.5, q = w - tc, w0 = q * (-0.5 + q * (1.0 - 0.5 * q)), w1 = 1.0 + q * q * (-2.5 + 1.5 * q), w2 = q * (0.5 + q * (2.0 - 1.5 * q)), w3 = q * q * (-0.5 + 0.5 * q), w12 = w1 + w2, p0 = (tc - 1.0) * uPx, p3 = (tc + 2.0) * uPx, p12 = (tc + w2 / w12) * uPx;
      vec4 h = texture(tOld, vec2(p12.x, p0.y)) * w12.x * w0.y + texture(tOld, vec2(p0.x, p12.y)) * w0.x * w12.y + texture(tOld, p12) * w12.x * w12.y + texture(tOld, vec2(p3.x, p12.y)) * w3.x * w12.y + texture(tOld, vec2(p12.x, p3.y)) * w12.x * w3.y;
      h /= w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y; vec4 e = s * 1.35 + 0.004, k = clamp(h, m - e, m + e);
      c = mix(c, k, keep); f.r = mix(f.r, texture(tOldFar, p).r, keep * 0.8);
    }
    gl_FragColor = max(c, 0.0); oFar = vec4(f, 0.0, 1.0);
  }`;

// Reads the low picture at a full-size pixel z metres away: neighbours that saw something at another distance do not count.
const JOIN = /* glsl */`
  layout(location = 1) out highp vec4 gInfo;
  varying vec2 vS; uniform sampler2D tCol, tInfo, tCloud, tFar; uniform mat4 uInvProj; uniform vec2 uPx;
  ${DEPTH}
  void main() {
    vec4 c = texture2D(tCol, vS), I = texture2D(tInfo, vS); float D = texture2D(tDepth, vS).r; vec4 v = uInvProj * vec4(vS * 2.0 - 1.0, 1.0, 1.0); float z = D >= 1.0 ? 6e4 : min(away(D) / max(-normalize(v.xyz).z, 0.05), 6e4);
    vec2 w = vS / uPx - 0.5, b = floor(w), q = w - b; vec4 sum = vec4(0.0), any = vec4(0.0), past = vec4(0.0); float ws = 0.0, wp = 0.0, near = 1e9; ivec2 top = textureSize(tCloud, 0) - 1;
    for (int i = 0; i < 4; i++) {
      ivec2 o = ivec2(i & 1, i >> 1), at = clamp(ivec2(b) + o, ivec2(0), top); vec4 k = texelFetch(tCloud, at, 0); vec2 f = texelFetch(tFar, at, 0).rg; float bi = (o.x == 0 ? 1.0 - q.x : q.x) * (o.y == 0 ? 1.0 - q.y : q.y) + 1e-4;
      float ok = max(1.0 - abs(log(max(z, 0.1) / max(f.g, 0.1))) * 6.0, 0.0); sum += k * bi * ok; ws += bi * ok; any += k * bi; near = min(near, k.a < 0.98 ? f.r : 1e9); if (f.g > f.r) { past += k * bi; wp += bi; }
    }
    vec4 k = ws > 0.02 ? sum / ws : (near < z ? any : vec4(0.0, 0.0, 0.0, 1.0));   // a thin thing no ray has hit: clouds behind it do not cover it
    // Along the edge of a near thing the cloud behind comes in by degrees, or the edge would be a staircase.
    if (near < 9e8 && wp > 0.0) {
      vec2 e = uNear.zw; float n = 2.0 * step(near, z); for (int i = 0; i < 4; i++) { vec2 o = i < 2 ? vec2(float(i) * 2.0 - 1.0, 0.0) : vec2(0.0, float(i) * 2.0 - 5.0); float dn = texture2D(tDepth, vS + o * e).r; n += dn >= 1.0 ? 1.0 : step(near, away(dn) / max(-normalize(v.xyz).z, 0.05)); }
      if (n > 0.5 && n < 5.5) k = mix(z < near ? k : vec4(0.0, 0.0, 0.0, 1.0), past / wp, n / 6.0);
    }
    gl_FragColor = vec4(c.rgb * k.a + k.rgb, 1.0); gInfo = vec4(I.rg, I.b * k.a * k.a, 1.0); gl_FragDepth = D;
  }`;

export class CloudPass {
  constructor() {
    const o = { depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VERT }, V = () => ({ value: null }), M = () => ({ value: new THREE.Matrix4() });
    const view = this.view = { uInvProj: M(), uCamWorld: M(), uNear: { value: new THREE.Vector4() }, tDepth: V(), uPx: { value: new THREE.Vector2() } };
    this.march = new THREE.ShaderMaterial({ ...o, fragmentShader: MARCH, uniforms: { ...paintUniforms, ...dials, uCloudLit: air.uCloudLit, uCloudMid: air.uCloudMid, uCloudShade: air.uCloudShade, ...view,
      uToSun: { value: new THREE.Vector3() }, uMove: { value: new THREE.Vector3() }, uFade: { value: 1 }, uJit: { value: 0 }, uBendK: { value: 0 }, uPix: { value: 0.001 }, uReach: { value: 4000 }, uDark: { value: 0 }, uGloom: { value: new THREE.Vector4() }, uTop: { value: 340 }, uTall: { value: 540 },   // above uTop there is no cloud at the moment · uTall: how high thunderheads are, from dark foot to white head
      uFlash: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] } } });
    this.settle = new THREE.ShaderMaterial({ ...o, fragmentShader: SETTLE, uniforms: { ...view, tNew: V(), tNewFar: V(), tOld: V(), tOldFar: V(), uWas: M(), uKeep: { value: 0 } } });
    this.join = new THREE.ShaderMaterial({ ...o, depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, fragmentShader: JOIN, uniforms: { ...view, tCol: V(), tInfo: V(), tCloud: V(), tFar: V() } });
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new THREE.Mesh(g, this.march); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false; this.cam = new THREE.Camera();
    this.lines = LINES; this.rts = null; this.n = 0; this.on = false; this.was = new THREE.Matrix4(); this.at = new THREE.Vector3(); this.m = new THREE.Matrix4(); this.none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.none.needsUpdate = true;
  }
  use(u) { Object.assign(this.march.uniforms, u); }   // the volume's textures
  size(w, h) {
    const k = Math.min(1, Math.max(0.5, this.lines / h)), W = Math.round(w * k), H = Math.round(h * k); if (this.rts?.[0].width === W && this.rts[0].height === H) return; this.free();
    this.rts = [0, 1, 2].map(i => { const t = new THREE.WebGLRenderTarget(W, H, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.textures[1].format = THREE.RGFormat; return t; }); this.view.uPx.value.set(1 / W, 1 / H); this.on = false;
  }
  free() { this.rts?.forEach(t => t.dispose()); this.rts = null; }
  draw(r, mat, to) { this.mesh.material = mat; r.setRenderTarget(to); r.render(this.scene, this.cam); }

  // The clouds in front of what rt holds. fade: 0 … 1, how much of them is left (they give way to the shell from high up).
  render(r, camera, rt, { fade, toSun, time, reach, bend, cut }) {
    const w = rt.width, h = rt.height, V = this.view; this.size(w, h); V.uInvProj.value.copy(camera.projectionMatrixInverse); V.uCamWorld.value.copy(camera.matrixWorld); V.tDepth.value = rt.depthTexture; V.uNear.value.set(camera.near, camera.far, 1 / w, 1 / h);
    this.shown = fade > 0; if (!this.shown) { this.on = false; return; }
    const u = this.march.uniforms, [now, a, b] = this.rts, [old, out] = this.n++ & 1 ? [a, b] : [b, a]; u.uFade.value = fade; u.uToSun.value.copy(toSun); u.uJit.value = (this.n * 0.61803399) % 1; u.uBendK.value = BEND * bend; u.uReach.value = reach;
    u.uMove.value.set(0.55 * time, 0.9 * time, 0.35 * time); u.uPix.value = 2 / camera.projectionMatrix.elements[5] / now.height;
    this.draw(r, this.march, now);
    // Where the last picture was taken from, seen from where the camera is now.
    const s = this.settle.uniforms, far = this.at.distanceTo(camera.position); s.uWas.value.copy(this.was).multiply(this.m.makeTranslation(camera.position.x - this.at.x, camera.position.y - this.at.y, camera.position.z - this.at.z));
    s.tNew.value = now.textures[0]; s.tNewFar.value = now.textures[1]; s.tOld.value = old.textures[0]; s.tOldFar.value = old.textures[1]; s.uKeep.value = this.on && !cut && far < 60 ? KEEP : 0;
    this.draw(r, this.settle, out); this.out = out; this.on = true;
    this.at.copy(camera.position); this.was.copy(camera.matrixWorld).setPosition(0, 0, 0).invert().premultiply(camera.projectionMatrix);
  }
  // The world with its clouds, into to (with depth, so that smoke and glass can be drawn over it).
  joinInto(r, rt, to) {
    const u = this.join.uniforms, T = this.shown ? this.out.textures : null; u.tCol.value = rt.textures[0]; u.tInfo.value = rt.textures[1]; u.tCloud.value = T ? T[0] : this.none; u.tFar.value = T ? T[1] : this.none;
    frame.uVeilMap.value = u.tCloud.value; frame.uVeilFar.value = u.tFar.value; frame.uVeilView.value.set(this.view.uNear.value.x, this.view.uNear.value.y, 1 / to.width, 1 / to.height).multiplyScalar(1); frame.uVeilOn.value = T ? 1 : 0;
    this.draw(r, this.join, to);
  }
  dispose() { this.free(); this.geo.dispose(); this.none.dispose(); for (const m of [this.march, this.settle, this.join]) m.dispose(); }
}
