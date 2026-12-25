// Shader code shared by everything the anime look draws: noise, the painter's light, the air, the cloud shadows and the
// second output (gInfo) that the ink lines are drawn from. All lighting is done in world space (Earth-centred), so "up" is
// just normalize(position). Colours are display colours in linear values: what palette.js says is what shows on screen.
import * as THREE from 'three';
import { GEO_BASIS, R } from '../sim/planet.js';
import { farUniforms, FAR_GLSL } from '../view/farShadow.js';
import { light, air } from './palette.js';
import { room, ROOM_GLSL } from '../garage/room.js';

// Set once a frame by pipeline.js.
export const frame = {
  uSun: { value: new THREE.Vector3(0, 1, 0) },
  uCam: { value: new THREE.Vector3() },
  uCamAlt: { value: 100 },
  uTime: { value: 0 },
  uEclipse: { value: 0 },           // how dark the Moon's shadow makes the land and air around the camera; 0 from space
  uSunHid: { value: 0 },            // share of the Sun the Moon hides from the camera, wherever that is (sky.js)
  uStorm: { value: 0 },             // 0 … 1, how near a storm is: sky and air turn dark (view/standing.js)
  uBoltFlash: { value: 0 },         // 0 … 1, a lightning's light on sky and air: one slow swell (sim/lightning.js)
  uGeoA: { value: new THREE.Matrix3().set(...GEO_BASIS) },
  uCloudMap: { value: null },       // latitude/longitude: how much cumulus stands there
  uCloudSpin: { value: new THREE.Vector2(1, 0) },   // cos, sin of the clouds' drift
  uCloudOn: { value: 1 },
  uBrush: { value: null },          // r dabs, g long strokes, b blotches with hard edges, a dry-brush grain
  uLeaf: { value: null },
  // Out in space (pipeline.js, overlay): how airless it is, the middle of the body close by, its light, and how far ink reaches.
  uVac: { value: 0 }, uHub: { value: new THREE.Vector3() }, uVacKey: { value: new THREE.Vector3(1, 1, 1) }, uVacShade: { value: new THREE.Vector3() }, uVacLow: { value: new THREE.Vector3() }, uInkReach: { value: 1 },
  uVeilMap: { value: null }, uVeilFar: { value: null }, uVeilView: { value: new THREE.Vector4() }, uVeilOn: { value: 0 },   // the clouds of this frame, for things drawn after them
};

export const NOISE = /* glsl */`
  float aHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float aHash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec2 aHash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  float aNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(aHash(i), aHash(i + vec3(1, 0, 0)), f.x), mix(aHash(i + vec3(0, 1, 0)), aHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(aHash(i + vec3(0, 0, 1)), aHash(i + vec3(1, 0, 1)), f.x), mix(aHash(i + vec3(0, 1, 1)), aHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float aNoise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(aHash2(i), aHash2(i + vec2(1, 0)), f.x), mix(aHash2(i + vec2(0, 1)), aHash2(i + vec2(1, 1)), f.x), f.y); }
  float aFbm(vec3 p) { return aNoise(p) * 0.55 + aNoise(p * 2.13 + 5.1) * 0.3 + aNoise(p * 4.4 + 11.7) * 0.15; }`;

// The hour of the day at a place, from the sine e of the sun's height there: x day, y gold, z dusk (each fades into the next).
const HOURS = /* glsl */`vec3 hours(float e) { return vec3(smoothstep(0.10, 0.38, e), smoothstep(-0.03, 0.12, e), smoothstep(-0.20, -0.04, e)); }`;

export const AIR = /* glsl */`
  uniform vec3 uSkyD0, uSkyD1, uSkyD2, uSkyG0, uSkyG1, uSkyG2, uSkyK0, uSkyK1, uSkyK2, uSkyN0, uSkyN1, uSkyN2, uGlowG, uGlowK, uHazeNear;
  uniform float uHazeFrom, uHazeTo, uHazeMax, uMist;
  // The sky's colour toward d (world) at a place with local up, s: 0 at the horizon … 1 overhead.
  vec3 skyToneAt(vec3 up, vec3 d, float s) {
    float e = dot(up, uSun); vec3 H = hours(e);
    float m = smoothstep(0.0, 0.34, s), t = smoothstep(0.22, 0.95, s);
    vec3 dc = mix(mix(uSkyD0, uSkyD1, m), uSkyD2, t), gc = mix(mix(uSkyG0, uSkyG1, m), uSkyG2, t);
    vec3 kc = mix(mix(uSkyK0, uSkyK1, m), uSkyK2, t), nc = mix(mix(uSkyN0, uSkyN1, m), uSkyN2, t);
    vec3 dh = d - up * dot(d, up), sh = uSun - up * e;
    float to = 0.5 + 0.5 * dot(dh, sh) / max(length(dh) * length(sh), 1e-4); to *= to;
    float low = 1.0 - smoothstep(0.0, 0.5, s);
    gc = mix(mix(gc * vec3(0.80, 0.86, 1.0), gc, to), uGlowG, 0.75 * to * low);
    kc = mix(mix(kc * vec3(0.72, 0.80, 1.05), kc, to), uGlowK, 0.8 * to * to * low);
    vec3 c = mix(nc, mix(kc, mix(gc, dc, H.x), H.y), H.z);
    // Near a storm: slate blue, darkest overhead, and lightning low over the horizon. From high above the sky is as always.
    if (uStorm > 0.001) {
      float st = uStorm * (1.0 - smoothstep(850.0, 2100.0, uCamAlt));
      vec3 sHor = vec3(0.15, 0.20, 0.29), sMid = vec3(0.058, 0.092, 0.175), sZen = vec3(0.020, 0.036, 0.085);
      vec3 sc = mix(mix(sHor, sMid, m), sZen, t) * mix(0.14, 1.0, H.z * 0.78 + H.y * 0.22);
      c = mix(c, sc, st * 0.86);
      c += vec3(0.20, 0.26, 0.46) * uBoltFlash * st * (0.30 + 0.70 * (1.0 - s)) * 0.55;
    }
    return c * (1.0 - 0.8 * uEclipse * uEclipse);
  }
  vec3 skyTone(vec3 d, float s) { return skyToneAt(normalize(uCam), d, s); }
  // The air between the camera and a place: colour c seen from dist metres away, h: its height above the sea.
  vec3 inAir(vec3 c, vec3 w, float dist, float h) {
    vec3 up = normalize(w), d = normalize(w - uCam); float thin = exp(-max(uCamAlt, 0.0) / 1800.0);
    float e = dot(up, uSun), day = smoothstep(-0.12, 0.2, e), orb = smoothstep(2000.0, 6000.0, uCamAlt);
    float stormH = uStorm * (1.0 - smoothstep(750.0, 1800.0, uCamAlt)) * (1.0 - uVac);
    float f = uHazeMax * (1.0 - exp(-max(dist - uHazeFrom - uCamAlt * 0.9, 0.0) / uHazeTo)) * mix(0.16 * mix(1.0, day, orb), 1.0, thin) * (1.0 - uVac);
    f = min(0.92, f * (1.0 + 0.45 * stormH));
    vec3 far = skyToneAt(up, d, 0.03), near = mix(far, far * uHazeNear / max(uSkyD0, vec3(0.05)), 0.85);
    vec3 a = mix(near, far, smoothstep(0.15, 0.75, f)) * mix(0.25, 1.0, day);
    // Haze is golden toward a low sun, and blue away from it.
    float mie = pow(max(dot(d, uSun), 0.0), 4.0) * (1.0 - 0.52 * smoothstep(0.22, 0.72, e)) * day * (1.0 - stormH * 0.75);
    a += mix(vec3(0.32, 0.17, 0.06), vec3(0.11, 0.10, 0.05), smoothstep(0.04, 0.36, e)) * mie * 0.52;
    if (stormH > 0.001) {
      vec3 stormAir = mix(vec3(0.085, 0.125, 0.21), far, 0.50) * mix(0.20, 1.0, day);
      a = mix(a, stormAir, stormH * 0.72) + vec3(0.16, 0.22, 0.40) * uBoltFlash * stormH * 0.38;
    }
    float mist = uMist * (1.0 + 0.72 * stormH) * thin * smoothstep(260.0, 1100.0, dist) * exp(-max(h - 2.0, 0.0) / (16.0 + 18.0 * stormH)) * day;
    return mix(mix(c, a, f), mix(a, far, 0.6), mist * (1.0 - f) * 0.7);
  }`;

// A cloud's life, 0 … 1 and round again, one turn in CLOUD_T seconds: it rises, stands, and dissolves. Returns how far it has
// grown and how much of it is left. clouds.js has the same in JavaScript (lifeOf).
export const CLOUD_T = 260;
export const CLOUD_LIFE = /* glsl */`
  vec2 cloudLife(float phase) { float f = fract(phase + uTime / ${CLOUD_T.toFixed(1)}); return vec2(smoothstep(0.02, 0.36, f), 1.0 - smoothstep(0.74, 0.98, f)); }`;

export const LIGHT = /* glsl */`
  uniform vec3 uSun, uCam, uKeyDay, uShadeDay, uKeyGold, uShadeGold, uKeyDusk, uShadeDusk, uKeyNight, uShadeNight;
  uniform float uCamAlt, uTime, uEclipse, uStorm, uBoltFlash, uCloudOn, uVac, uInkReach; uniform vec3 uHub, uVacKey, uVacShade, uVacLow;
  uniform sampler2D uCloudMap, uBrush; uniform vec2 uCloudSpin; uniform mat3 uGeoA;
  const float RP = ${R.toFixed(1)};
  ${HOURS}${CLOUD_LIFE}
  // The light at a place whose sun stands at e: in the sun and in the shade. From space the night side is darker, but still blue: never black, or the Earth looks like a hole in the stars.
  void dayLight(float e, out vec3 key, out vec3 shade) {
    vec3 H = hours(e);
    float orb = smoothstep(1400.0, 4500.0, uCamAlt), nkScale = mix(1.0, 0.72, orb);
    key = mix(uKeyNight * nkScale, mix(uKeyDusk, mix(uKeyGold, uKeyDay, H.x), H.y), H.z);
    shade = mix(uShadeNight * nkScale, mix(uShadeDusk, mix(uShadeGold, uShadeDay, H.x), H.y), H.z);
    if (uStorm > 0.001) {
      float sl = uStorm * (1.0 - smoothstep(850.0, 2100.0, uCamAlt));
      key = mix(key, key * vec3(0.88, 0.91, 0.98), sl * 0.36);
      shade = mix(shade, shade * vec3(0.48, 0.56, 0.76), sl * 0.72) + vec3(0.10, 0.14, 0.26) * uBoltFlash * sl;
    }
    float ec = 1.0 - 0.8 * uEclipse * uEclipse; key *= ec; shade *= ec;
  }
  // Without air: hard white sunlight, a deep cool shade, and a glow thrown back by the Earth or the Moon below.
  void airless(vec3 N, vec3 up, inout vec3 key, inout vec3 shade) { key = mix(key, uVacKey, uVac); shade = mix(shade, uVacShade + uVacLow * smoothstep(0.45, -0.95, dot(N, up)), uVac); }
  vec3 spaceTone(vec3 r, vec3 up) { float d = dot(r, up); return mix(uVacLow * 1.5 + vec3(0.02, 0.03, 0.07), vec3(0.016, 0.028, 0.085), smoothstep(-0.55, -0.15, d)); }   // what shiny things mirror out there
  // A place on the planet in metres, on the grid of the cube's face it lies on (as tiles.js has it). A product with a direction square to w would always be 0.
  vec2 gridAt(vec3 w) { vec3 n = normalize(w), a = abs(n); return atan(a.y >= max(a.x, a.z) ? n.xz / a.y : a.x >= a.z ? n.yz / a.x : n.xy / a.z) * RP; }
  vec2 llUv(vec3 d) { vec3 g = uGeoA * d; return vec2(atan(g.y, g.x) * 0.15915494 + 0.5, asin(clamp(g.z, -1.0, 1.0)) * 0.31830989 + 0.5); }
  vec3 cloudSpin(vec3 d) { return vec3(d.x, d.y * uCloudSpin.x - d.z * uCloudSpin.y, d.y * uCloudSpin.y + d.z * uCloudSpin.x); }
  // 1 in the sun, 0 under a cloud: painted shadows with a clear, brushed edge that slide over the land.
  float cloudSun(vec3 w, float wob) {
    vec3 up = normalize(w); float e = dot(up, uSun), h = length(w) - RP;
    if (e < 0.03 || h > 175.0) return 1.0;
    vec3 d = cloudSpin(normalize(w + uSun * (180.0 - h) / max(e, 0.35)));
    vec2 cm = textureLod(uCloudMap, llUv(d), 0.0).rg, cl = cloudLife(cm.g); float c = cm.r * sqrt(cl.x) * cl.y + (wob - 0.5) * 0.22;
    return 1.0 - 0.8 * uCloudOn * smoothstep(0.32, 0.46, c) * smoothstep(0.03, 0.2, e);
  }
  vec4 info(vec3 nView, float ink) { return vec4(nView.xy * 0.5 + 0.5, ink, 1.0); }   // for the ink lines (post.js)
  ${ROOM_GLSL}`;

// Smoke, glass and lights are drawn after the clouds: how much of them the cloud in front lets through.
export const VEIL = /* glsl */`
  uniform sampler2D uVeilMap, uVeilFar; uniform vec4 uVeilView; uniform float uVeilOn;
  float cloudVeil() {
    if (uVeilOn < 0.5) return 1.0; vec2 uv = gl_FragCoord.xy * uVeilView.zw; float z = uVeilView.x * uVeilView.y / (uVeilView.y - gl_FragCoord.z * (uVeilView.y - uVeilView.x)), d = texture(uVeilFar, uv).r;
    return mix(1.0, texture(uVeilMap, uv).a, smoothstep(d * 0.6, d + 4.0, z));
  }`;

export const INFO_OUT = 'layout(location = 1) out highp vec4 gInfo;\n';
// Everything a painted material needs, in order.
export const PAINT = `${LIGHT}${NOISE}${AIR}${FAR_GLSL}`;
export const paintUniforms = { ...light, ...air, ...frame, ...farUniforms, ...room };
