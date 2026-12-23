// Grass painted onto the ground as upright tufts. Each tuft belongs to a square of the land and stays there, but it always
// stands up toward the viewer, like the strokes in docs/reference/art-target-andes.webp. Close by the tufts have their real
// size; from further away they are painted larger (one doubling dissolves into the next), so the strokes stay about as big
// on the screen and a meadow never turns into a blur. No geometry: it all happens in the ground shader (toy.js).
import * as THREE from 'three';

const sheet = { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) }; sheet.value.needsUpdate = true;   // no grass until the picture is in
new THREE.TextureLoader().load('assets/textures/tufts.png', t => { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; sheet.value = t; }, undefined, () => {});
export const tuftLook = {
  uTuftTex: sheet,
  uTuftM: { value: 1.3 },       // height of the tufts close by (m)
  uTuftPx: { value: 30 },       // about how tall they are painted from further away (pixels)
  uTuftGold: { value: 0.92 },   // how strongly they show on dry grass …
  uTuftGreen: { value: 0.8 },   // … and on green meadows
};
export const TUFT_GLSL = /* glsl */`
  uniform sampler2D uTuftTex; uniform float uTuftM, uTuftPx, uTuftGold, uTuftGreen;
  // P: this point and up: the local up, both in view space; p: metres along the ground; dens: how many squares have a tuft (0..1).
  // Returns how much a blade covers the pixel, its tone (0 at the root, 1 at the tip), the shade under the tufts, and a number of its own.
  vec4 gTufts(vec3 P, vec3 up, vec2 p, float dens) {
    float iF = max(abs(dFdx(P.x / -P.z)), 1e-6), m = -P.z * iF, show = 1.0 - smoothstep(0.42, 0.95, m); vec4 o = vec4(0.0, 0.5, 0.0, 0.5);   // iF: a pixel's width at 1 m, m: at this point
    vec2 px = dFdx(p), py = dFdy(p); vec3 dx = dFdx(P), dy = dFdy(P); float det = px.x * py.y - px.y * py.x;
    if (show <= 0.0 || dens <= 0.0 || abs(det) < 1e-10) return o;
    vec3 U = (dx * py.y - dy * px.y) / det, V = (dy * px.x - dx * py.x) / det; U -= up * dot(U, up); V -= up * dot(V, up);                  // a metre of p along the level ground
    vec3 toC = normalize(-P); float se = clamp(dot(toC, up), 0.0, 1.0), fs = max(sqrt(1.0 - se * se), 0.62); vec3 T = toC - up * se; T /= max(length(T), 1e-3);
    vec2 tc = vec2(dot(T, U) / max(dot(U, U), 1e-6), dot(T, V) / max(dot(V, V), 1e-6)), s0 = P.xy / -P.z; vec3 Q = P + up; vec2 uS = Q.xy / -Q.z - s0; uS /= max(length(uS), 1e-7);
    float lv = max(log2(uTuftPx * m / uTuftM), 0.0), k0 = floor(lv), kf = lv - k0;
    for (int j = 0; j < 2; j++) {
      float wj = j == 0 ? 1.0 - smoothstep(0.45, 1.0, kf) : smoothstep(0.0, 0.55, kf); if (wj < 0.01) continue;
      float lev = k0 + float(j), h = uTuftM * exp2(lev), c = h * 0.8, L = min(h * fs / max(se, 0.02), 1.5 * c); h = min(h, L * se / fs);   // looking along the ground they get shorter
      vec2 b0 = floor((p + tc * L * 0.5) / c - 0.5);
      for (int i = 0; i < 4; i++) {
        vec2 cell = b0 + vec2(float(i & 1), float(i >> 1)); float r = gHash(vec3(cell, lev * 7.0 + 0.5)), on = smoothstep(dens, dens - 0.15, r) * wj; if (on < 0.02) continue;
        vec3 rr = fract(r * vec3(57.31, 91.73, 133.37)); vec2 d = (cell + 0.5 + (rr.xy - 0.5) * 0.7) * c - p; vec3 B = P + U * d.x + V * d.y;
        vec2 s = s0 - B.xy / -B.z; float hs = h * fs / -B.z * (0.75 + 0.55 * rr.z); vec2 t = vec2(dot(s, vec2(uS.y, -uS.x)), dot(s, uS)) / hs; t.x += 0.5;
        if (t.x <= 0.0 || t.x >= 1.0 || t.y <= 0.0 || t.y >= 1.0) continue;
        vec3 k = textureLod(uTuftTex, vec2((t.x + floor(fract(rr.x * 7.7) * 8.0)) * 0.125, t.y), max(log2(128.0 * iF / hs) - 0.4, 0.0)).rgb;
        float a = k.r * on; o.y = mix(o.y, k.g, a); o.w = mix(o.w, rr.y, step(0.5, k.r)); o.x += a * (1.0 - o.x); o.z = max(o.z * (1.0 - a), k.b * on);
      }
    }
    o.xz *= show; return o;
  }`;
