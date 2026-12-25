// WebGL 2.0 / GLSL 300 es Volumetric Sky, Clouds & Space Pipeline for Paper Rocket.
// Renders all four atmospheric progression stages in one continuous spherical model:
//   Stage 1: Troposphere (0–12 km eq. / 0–450 m) — sculpted volumetric cumulus clouds, crepuscular light shafts, vibrant cyan-azure sky.
//   Stage 2: Stratosphere (12–35 km eq. / 450–1500 m) — deep indigo zenith, bright cyan curved horizon, cloud carpet below, cirrus wisps, radial sunbeams.
//   Stage 3: Mesosphere & Kármán Line (35–90 km eq. / 1500–4500 m) — pitch-black starry upper sky, glowing blue Rayleigh atmospheric rim, curved cloud formations with surface shadows.
//   Stage 4: Low Earth Orbit / Space (100+ km eq. / 4500+ m) — vacuum stars, translucent glowing spherical atmospheric envelope encircling Earth, planetary volumetric clouds & cloud shadows.
//
// Performance architecture:
//   Pass 1 (Full-res MSAA HDR + DepthTexture): Main Three.js 3D scene (planet, sea, biplane, hoops, props, puffs).
//   Pass 2 (Half-res 50% HDR): Pure procedural GLSL 300 es raymarched volumetric clouds (Simplex/Value FBM + 3D Worley cellular domes),
//          Beer-Lambert + 5-step secondary light march + dual-lobe Henyey-Greenstein + Powder effect, fixed blue-noise dithering,
//          adaptive step sizing, localized crepuscular light shafts, and high-altitude cirrus wisps.
//   Pass 3 (Full-res Composite): Bilateral depth-aware upsampling (preserves crisp biplane/hoop/horizon edges),
//          full-res Rayleigh + Mie + Ozone spherical atmospheric scattering, translucent orbital atmospheric shell,
//          full-res directional cloud shadows projected onto terrain & ocean, crisp multi-layer stars & sun corona,
//          followed by NeutralToneMapping + sRGB encoding.

import * as THREE from 'three';
import { R, clamp, smooth, geoOfDir } from '../sim/planet.js';
import { space, DAY, MOON, SUN, sunDir, moonPos, moonFrame, spaceOfWorld, homeHours, solarHours, dayOfYear, tOfClock, clockText } from '../sim/celestial.js';
import { moonSunHidden } from '../sim/moon.js';
import { horizonRadius } from './bend.js';
import { AIR } from '../sim/size.js';
import { installPlanetLight } from './planetLight.js';
import { standing } from './standing.js';

// Map game altitude (metres above 6 km toy Earth) to real-Earth equivalent km (0..160+).
export function altToKm(altM) {
  const a = Math.max(0, altM);
  if (a <= 450) return (a / 450) * 12;                         // Stage 1: Troposphere (0–12 km)
  if (a <= 1500) return 12 + ((a - 450) / 1050) * 23;          // Stage 2: Stratosphere (12–35 km)
  if (a <= 4500) return 35 + ((a - 1500) / 3000) * 55;         // Stage 3: Mesosphere & Karman Line (35–90 km)
  if (a <= 5500) return 90 + ((a - 4500) / 1000) * 10;         // Karman -> LEO transition (90–100 km)
  return 100 + Math.min(100, ((a - 5500) / 14500) * 60);       // Stage 4: Low Earth Orbit / Space (100–200 km)
}

export function kmToAlt(km) {
  const k = Math.max(0, km);
  if (k <= 12) return (k / 12) * 450;
  if (k <= 35) return 450 + ((k - 12) / 23) * 1050;
  if (k <= 90) return 1500 + ((k - 35) / 55) * 3000;
  if (k <= 100) return 4500 + ((k - 90) / 10) * 1000;
  return 5500 + ((k - 100) / 60) * 14500;
}

export function stageForAlt(altM) {
  const altKm = altToKm(altM);
  if (altKm < 12) return { index: 1, name: 'Troposphere', altKm };
  if (altKm < 35) return { index: 2, name: 'Stratosphere', altKm };
  if (altKm < 90) return { index: 3, name: 'Mesosphere & Kármán Line', altKm };
  return { index: 4, name: 'Low Earth Orbit', altKm };
}

// Fast 32x32 toroidal Void-and-Cluster blue noise texture (~8 ms at boot, zero external image assets).
function createBlueNoiseTexture() {
  const S = 32, N = S * S, RAD = 4, SIG2 = 2 * 1.5 * 1.5;
  const K = 2 * RAD + 1, ker = new Float32Array(K * K);
  for (let dy = -RAD; dy <= RAD; dy++)
    for (let dx = -RAD; dx <= RAD; dx++)
      ker[(dy + RAD) * K + (dx + RAD)] = Math.exp(-(dx * dx + dy * dy) / SIG2);

  const energy = new Float32Array(N), used = new Uint8Array(N), rank = new Uint16Array(N);
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const splat = (idx) => {
    const cx = idx & (S - 1), cy = idx >> 5;
    for (let dy = -RAD; dy <= RAD; dy++) {
      const row = ((cy + dy) & (S - 1)) << 5, krow = (dy + RAD) * K;
      for (let dx = -RAD; dx <= RAD; dx++) energy[row | ((cx + dx) & (S - 1))] += ker[krow + dx + RAD];
    }
  };

  let cur = Math.floor(rnd() * N);
  used[cur] = 1; splat(cur); rank[cur] = 0;
  for (let r = 1; r < N; r++) {
    let best = 0, minE = 1e9;
    for (let i = 0; i < N; i++) {
      if (!used[i]) {
        const e = energy[i] + rnd() * 1e-6;
        if (e < minE) { minE = e; best = i; }
      }
    }
    used[best] = 1; splat(best); rank[best] = r;
  }

  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const v = Math.floor((rank[i] * 255) / (N - 1));
    data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Oversized fullscreen triangle (avoids diagonal helper-pixel overdraw).
function makeFullscreenTriangle() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return geo;
}

// ---------- Shared GLSL 300 es library (Pure procedural 3D noise + cloud density + ray/sphere utils) ----------
const FULLSCREEN_VS = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Shared procedural noise & cloud field included in both volumetric raymarch & full-res shadow projection.
const GLSL_COMMON = /* glsl */ `
const float PI = 3.14159265359;
const float TRUE_R = 12000.0;

// Cloud shell bounds above effective planet surface (metres): one unified real layer (115..275 m) well below jet cruise (340..610 m).
const float CLOUD_MIN = 115.0;
const float CLOUD_MAX = 275.0;
const float CIRRUS_ALT = 640.0;

// Atmospheric shell bounds (metres above effective planet surface).
const float ATMO_ENV_H = 1040.0;   // Translucent glowing blue outer envelope rim (Refs 4 & 5)
const float ATMO_MAX_H = 2027.0;  // Smooth outer atmospheric halo limit

// Ray-sphere intersection for sphere centered at origin with radius rad.
// Returns (tNear, tFar); tFar < 0.0 means miss.
vec2 raySphere(vec3 ro, vec3 rd, float rad) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - rad * rad;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

// Reconstruct world-space unit ray direction & view-space forward cosine from screen UV.
void getViewRay(vec2 uv, mat4 invProj, mat4 camWorld, out vec3 rayDir, out float cosView) {
  vec4 clip = vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec4 viewP = invProj * clip;
  vec3 viewDir = normalize(viewP.xyz / viewP.w);
  cosView = max(-viewDir.z, 1e-4);
  rayDir = normalize((camWorld * vec4(viewDir, 0.0)).xyz);
}

// Linearize depth from WebGL [0,1] depth texture to Euclidean ray distance.
float depthToDist(float rawDepth, float nearP, float farP, float cosView) {
  float ndc = rawDepth * 2.0 - 1.0;
  float linZ = (2.0 * nearP * farP) / (farP + nearP - ndc * (farP - nearP));
  return linZ / cosView;
}

// Sunlight after the air (same curve as planetLight.js). e = sine of the sun's height above the local horizon:
// white at noon, golden low down, orange-red at the horizon.
vec3 sunTint(float e) {
  float airmass = 1.0 / (max(e, 0.0) + 0.10);
  return exp(-vec3(0.040, 0.115, 0.32) * max(airmass - 0.91, 0.0));
}

// Fraction of the Sun's disc hidden by the Moon seen from p (0 none .. 1 total). Discs of angular radius sunR and
// the Moon's, overlap approximated smoothly (good to a few %).
float eclipseFrac(vec3 p, vec3 sunDir, vec3 moonPos, float moonR, float sunR) {
  vec3 d = moonPos - p;
  float dl = length(d);
  float rm = asin(min(1.0, moonR / dl));
  float g = 2.0 * asin(clamp(0.5 * length(d / dl - sunDir), 0.0, 1.0));   // acos loses precision near 1 in float32
  if (g >= sunR + rm) return 0.0;
  float k = clamp((sunR + rm - g) / (2.0 * sunR), 0.0, 1.0);
  return min(k * k * (3.0 - 2.0 * k), (rm / sunR) * (rm / sunR));
}

float remap(float v, float lo, float hi, float nlo, float nhi) {
  return nlo + clamp((v - lo) / max(hi - lo, 1e-5), 0.0, 1.0) * (nhi - nlo);
}

// Fast, precision-safe arithmetic 3D hashes (Dave Hoskins style — zero sin() GPU divergence).
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx);
}

// Smooth 3D value noise (Simplex-like smoothness via quintic Hermite).
float vnoise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(
      mix(hash13(i + vec3(0, 0, 0)), hash13(i + vec3(1, 0, 0)), u.x),
      mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), u.x),
      u.y
    ),
    mix(
      mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), u.x),
      mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), u.x),
      u.y
    ),
    u.z
  );
}

// 3-octave 3D FBM.
float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise3D(p);
    p = p * 2.07 + vec3(17.1, 31.7, 11.3);
    a *= 0.48;
  }
  return v;
}

// Fast 2x2x2 3D Worley (cellular) noise — 8 neighbors instead of 27 (3.4x faster!).
// Jitter constrained to [0.18, 0.82] guarantees seamless billowy spherical domes with zero grid seams.
float worley3D(vec3 p) {
  vec3 base = floor(p - 0.5);
  vec3 frac = p - base;
  float dMin = 2.0;
  for (int z = 0; z <= 1; z++) {
    for (int y = 0; y <= 1; y++) {
      for (int x = 0; x <= 1; x++) {
        vec3 cell = vec3(float(x), float(y), float(z));
        vec3 rnd = hash33(base + cell);
        vec3 pt = cell + 0.18 + 0.64 * rnd;
        vec3 diff = pt - frac;
        dMin = min(dMin, dot(diff, diff));
      }
    }
  }
  return clamp(sqrt(dMin), 0.0, 1.0);
}

// Gentle planetary rotation for drifting clouds without any pole seams.
vec3 driftDir(vec3 d, float t) {
  float a = t * 0.00055;
  float c = cos(a), s = sin(a);
  return vec3(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
}

// World-anchored spherical cloud coordinate: rock-solid during camera motion & bend.js transition.
void cloudCoords(vec3 worldP, vec3 planetCenter, float planetRadius, float time, out float h, out vec3 dir, out vec3 pShell) {
  vec3 q = worldP - planetCenter;
  h = length(q) - planetRadius;
  dir = driftDir(normalize(worldP), time);
  pShell = dir * (TRUE_R + h);
}

// Fast macro cloud silhouette (ZERO worley3D — used for empty-space early-out, deep light-march steps & surface shadows!).
float evalCloudMacro(vec3 pShell, float hf, float scale, float thresh, float homeClearing, out vec3 pw, out float cov) {
  cov = 0.0;
  pw = pShell * scale;
  if (hf <= 0.0 || hf >= 1.0) return 0.0;

  // Cheap single-sample organic domain warp (breaks up grid alignment -> organic cloud clusters & sweeping arcs!)
  float w = vnoise3D(pw * 0.65 + vec3(1.7, 9.2, 4.3)) - 0.5;
  pw += vec3(w, w * 0.6, -w) * 0.85;

  float macro = vnoise3D(pw * 0.74) * 0.62 + vnoise3D(pw * 1.52 + vec3(5.2, 3.1, 7.4)) * 0.38;
  cov = smoothstep(thresh, thresh + 0.22, macro) * homeClearing;
  if (cov <= 0.002) return 0.0;

  float maxH = clamp(0.26 + cov * 0.74, 0.18, 1.0);
  float vertical = smoothstep(0.0, 0.13, hf) * (1.0 - smoothstep(maxH * 0.44, maxH, hf));
  return cov * vertical;
}

// Multi-lobed sculpted cauliflower cumulus clouds — matches the plush cotton-ball domes of Refs 1-5 at 60 FPS!
// Outputs lobeAO (0 in deep valley crevices -> 1 on exposed spherical cotton domes) for crisp 3D Pixar-style relief!
float evalCloudLayer(vec3 pShell, float hf, float scale, float thresh, float homeClearing, int detailLevel, out float lobeAO) {
  lobeAO = 1.0;
  vec3 pw;
  float cov;
  float macroDens = evalCloudMacro(pShell, hf, scale, thresh, homeClearing, pw, cov);
  if (macroDens <= 0.002) return 0.0;

  // Detail 0: fast macro-only density for deep secondary light-march steps & surface shadows
  if (detailLevel == 0) {
    return smoothstep(0.08, 0.36, macroDens);
  }

  // Detail 1 & 2: Primary plump 3D Worley spheres (true 1:1 cotton-ball cauliflower lobes with deep valleys!)
  float w1 = 1.0 - worley3D(pw * 2.85);
  float lobe1 = smoothstep(0.12, 0.84, w1);

  // Fast ridged billow secondary cauliflower puffs
  float billow2 = 1.0 - abs(vnoise3D(pw * 5.8 + vec3(3.7, 1.9, 6.2)) - 0.5) * 2.0;
  float lobe2 = smoothstep(0.12, 0.86, billow2);
  float lobes = lobe1 * 0.68 + lobe2 * 0.32;

  // Ambient occlusion signal: deep pockets between adjacent Worley spheres darken softly with cool sky blue!
  lobeAO = clamp(0.32 + 0.68 * lobes, 0.25, 1.0);

  // Lobes directly sculpt the billowing vertical cumulus turrets!
  float maxH = clamp(0.18 + cov * 0.46 + lobes * 0.50, 0.16, 1.0);
  float vertical = smoothstep(0.0, 0.14, hf) * (1.0 - smoothstep(maxH * 0.40, maxH, hf));
  if (vertical <= 0.002) return 0.0;

  float shape = vertical * cov * (0.14 + 1.28 * lobes);

  if (detailLevel >= 2) {
    // Soft velvety outer micro-puff modulation (1 cheap value noise tap)
    float fluff = 1.0 - abs(vnoise3D(pw * 10.8 + vec3(7.1, 4.4, 2.9)) - 0.5) * 2.0;
    float edgeMask = 1.0 - smoothstep(0.24, 0.68, shape);
    shape -= (1.0 - fluff) * 0.14 * edgeMask;
  }

  return smoothstep(0.14, 0.38, shape);
}

float sampleCloudDensity(
  vec3 worldP,
  vec3 planetCenter,
  float planetRadius,
  float altitudeKm,
  float time,
  float coverageBias,
  int detailLevel,
  out float normH,
  out float lobeAO
) {
  float h;
  vec3 dir, pShell;
  cloudCoords(worldP, planetCenter, planetRadius, time, h, dir, pShell);

  normH = 0.5;
  lobeAO = 1.0;
  if (h < CLOUD_MIN || h > CLOUD_MAX) {
    return 0.0;
  }

  // Soft sunny clearing directly over the Buenos Aires home runway (+Y) so the opening glide stays unobstructed
  float rawUp = normalize(worldP).y;
  float homeClearing = mix(0.20, 1.0, smoothstep(0.9994, 0.9942, rawUp));

  // Single unified 3D volumetric cloud layer from ground to orbit — rarer clouds, identical from space and up close.
  float hf = (h - CLOUD_MIN) / (CLOUD_MAX - CLOUD_MIN);
  float thresh = 0.665 - coverageBias * 0.18;
  float aoTmp = 1.0;
  float d = evalCloudLayer(pShell, hf, 0.00145, thresh, homeClearing, detailLevel, aoTmp);
  normH = hf;
  lobeAO = aoTmp;

  return d;
}

// Cloud shadow on the ground, the sea, the plane and everything else: march the sun ray through the heights where
// the clouds are actually drawn (lobe detail, so the shadow has the cloud's shape), Beer-Lambert. 0 = full sun.
float computeSurfaceCloudShadow(
  vec3 hitPos,
  vec3 planetCenter,
  float planetRadius,
  vec3 sunDir,
  float altitudeKm,
  float time,
  float coverageBias
) {
  vec3 q = hitPos - planetCenter;
  float h = length(q) - planetRadius;
  if (h > 260.0) return 0.0;

  // Sunlight there at all? (true up: the sun's height is a property of the place, not of the bend)
  float sunElev = dot(normalize(hitPos), sunDir);
  float sunK = smoothstep(0.0, 0.12, sunElev);
  if (sunK <= 0.0) return 0.0;

  float dummyH, dummyAO;
  float d = 0.0;
  for (int i = 0; i < 4; i++) {
    float shellH = 130.0 + float(i) * 36.0;           // 130, 166, 202, 238 m: the dense part of the cloud layer
    if (shellH < h + 4.0) continue;
    vec2 hit = raySphere(q, sunDir, planetRadius + shellH);
    if (hit.y > 0.0) d += sampleCloudDensity(hitPos + sunDir * hit.y, planetCenter, planetRadius, altitudeKm, time, coverageBias, 1, dummyH, dummyAO);
  }
  return clamp(1.0 - exp(-d * 1.6), 0.0, 0.92) * sunK;
}
`;

// ---------- PASS 2: Half-Resolution Volumetric Cloud & Light-Shaft Raymarcher ----------
const VOLUMETRIC_FS = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D u_depthTex;
uniform sampler2D u_blueNoise;
uniform mat4 u_invProj;
uniform mat4 u_camWorld;
uniform vec3 u_cameraPos;
uniform vec3 u_planetCenter;
uniform float u_planetRadius;
uniform vec3 u_lightDir;
uniform float u_altitude;     // Real-Earth equivalent km (0..160+)
uniform float u_camAlt;       // Game world altitude in metres
uniform float u_time;
uniform float u_near;
uniform float u_far;
uniform int u_frame;
uniform float u_coverage;     // User/runtime coverage bias (-0.3..+0.3)
uniform float u_cloudDensity; // Density multiplier (default 1.0)
uniform float u_lightShafts;  // Crepuscular shaft strength (default 1.0)
uniform float u_cirrus;       // High-altitude cirrus strength (default 1.0)
uniform float u_eclipseCam;   // share of the Sun hidden by the Moon, seen from the camera

${GLSL_COMMON}

float henyeyGreenstein(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1e-4, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
}

// Evaluate high-altitude silky cirrus wisps via 1 analytic sphere hit (Stage 1-2 Stratosphere).
vec4 evalCirrus(vec3 ro, vec3 rayDir, float tMax, float cosSun) {
  if (u_cirrus <= 0.001) return vec4(0.0);
  float cirrusVis = smoothstep(4.0, 14.0, u_altitude) * (1.0 - smoothstep(42.0, 88.0, u_altitude));
  // Subtle wisps visible in Troposphere too, peaking in Stratosphere
  cirrusVis = max(cirrusVis, 0.28 * (1.0 - smoothstep(12.0, 45.0, u_altitude)));
  if (cirrusVis <= 0.01) return vec4(0.0);

  vec2 hit = raySphere(ro, rayDir, u_planetRadius + CIRRUS_ALT);
  float tHit = (length(ro) < u_planetRadius + CIRRUS_ALT) ? hit.y : hit.x;
  if (tHit <= 0.0 || tHit >= tMax) return vec4(0.0);

  vec3 p = u_cameraPos + rayDir * tHit;
  vec3 dir = driftDir(normalize(p), u_time * 1.8);
  vec3 sp = dir * (TRUE_R + CIRRUS_ALT) * 0.0014;
  // Wind-sheared silky wisps
  vec3 sheared = sp * vec3(1.0, 0.45, 2.6) + vec3(fbm3(sp * 1.4) * 0.65);
  float w = fbm3(sheared);
  float alpha = smoothstep(0.56, 0.84, w) * 0.24 * cirrusVis * u_cirrus;
  // Distance fade toward far horizon
  alpha *= 1.0 - smoothstep(3500.0, 9500.0, tHit);
  if (alpha <= 0.002) return vec4(0.0);

  // Lit by the local sun: white by day, gold and pink at sunset (high wisps keep the sun longest), dim at night.
  float e = dot(normalize(p), u_lightDir);
  float vis = smoothstep(-0.10, 0.02, e);
  float skyK = smoothstep(-0.24, 0.28, e);
  vec3 amb = mix(vec3(0.030, 0.040, 0.075), vec3(0.45, 0.62, 0.88), skyK);
  vec3 col = amb * 0.6 + vec3(1.10, 1.02, 0.98) * sunTint(max(e, 0.0)) * vis * 0.75;
  col += vec3(0.35, 0.28, 0.16) * pow(max(0.0, cosSun), 8.0) * vis;
  return vec4(col * alpha, alpha);
}

// Localized crepuscular light shafts streaming diagonally down through gaps in the cumulus deck (Refs 1 & 2!).
vec3 evalLightShafts(vec3 ro, vec3 rayDir, float tMax, float jitter, float cosSun) {
  float tropoFactor = 1.0 - smoothstep(10.0, 26.0, u_altitude);
  float eCam = dot(normalize(u_cameraPos), u_lightDir);
  float sunUp = smoothstep(0.0, 0.10, eCam);   // no sunbeams once the sun has set here
  if (u_lightShafts <= 0.001 || tropoFactor <= 0.01 || cosSun < 0.0 || sunUp <= 0.0) return vec3(0.0);

  float shaftDist = min(tMax, 2300.0);
  if (shaftDist < 30.0) return vec3(0.0);

  const int SHAFT_STEPS = 12;
  float dt = shaftDist / float(SHAFT_STEPS);
  // Forward scattering only: beams show when looking toward the sun, not as bright wedges across the ground.
  float phase = (pow(cosSun, 4.0) * 0.55 + pow(cosSun, 24.0) * 0.9) * sunUp;

  float litSum = 0.0;
  float cloudLowR = u_planetRadius + 145.0;
  float cloudMidR = u_planetRadius + 215.0;
  float dummyH, dummyAO;

  for (int i = 0; i < SHAFT_STEPS; i++) {
    float t = (float(i) + jitter) * dt;
    vec3 p = u_cameraPos + rayDir * t;
    vec3 q = p - u_planetCenter;
    float h = length(q) - u_planetRadius;
    if (h > 270.0 || h < -5.0) continue;

    // Trace from sample point toward sun across two cloud heights for crisp shaft/shadow stripes (fast macro detail 0!)
    float occ = 0.0;
    vec2 hit1 = raySphere(q, u_lightDir, cloudLowR);
    if (hit1.y > 0.0) occ += sampleCloudDensity(p + u_lightDir * hit1.y, u_planetCenter, u_planetRadius, u_altitude, u_time, u_coverage, 0, dummyH, dummyAO);
    vec2 hit2 = raySphere(q, u_lightDir, cloudMidR);
    if (hit2.y > 0.0) occ += sampleCloudDensity(p + u_lightDir * hit2.y, u_planetCenter, u_planetRadius, u_altitude, u_time, u_coverage, 0, dummyH, dummyAO) * 0.75;

    float altWeight = smoothstep(0.0, 75.0, h) * (1.0 - smoothstep(180.0, 270.0, h));
    float beam = exp(-occ * 4.0);   // soft: partial cloud gives partial light
    litSum += beam * (0.45 + 0.55 * altWeight) * (1.0 - t / 2500.0);
  }

  float shaftIntensity = (litSum / float(SHAFT_STEPS)) * phase * tropoFactor * u_lightShafts * 0.42;
  vec3 warmBeam = vec3(1.24, 1.12, 0.82) * sunTint(eCam);
  return warmBeam * shaftIntensity;
}

// March a single cloud interval [t0, t1], accumulating premultiplied cloud radiance & transmittance.
// Uses two-speed empty-space skipping (big steps in clear air -> fine silky steps inside clouds!)
// and Pixar-style Worley lobe relief + blue-sky crevice AO (matching Refs 1-5!).
void marchCloudInterval(
  float t0,
  float t1,
  int steps,
  float jitter,
  vec3 ro,
  vec3 rayDir,
  float cosSun,
  float spaceFactor,
  float orbitalBlend,
  inout vec3 accumLight,
  inout float transmittance,
  inout float weightedDist,
  inout float weightSum
) {
  float span = t1 - t0;
  if (span <= 1.0 || transmittance < 0.015) return;

  // Dual-lobe Henyey-Greenstein: bright sunlit forward silver lining + creamy soft backscatter
  float hgFwd = henyeyGreenstein(cosSun, 0.76);
  float hgBack = henyeyGreenstein(cosSun, -0.22);
  float phasePrimary = mix(hgBack, hgFwd, 0.62) * 2.8 + 0.45;
  float phaseMulti = mix(0.88, 1.25, 0.5 + 0.5 * cosSun);

  // Higher extinction gives plush, crisp-edged, sculptural cotton-ball domes (Refs 1-5)
  float sigmaT = mix(0.048, 0.058, orbitalBlend) * u_cloudDensity;
  float sigmaS = mix(0.032, 0.038, orbitalBlend) * u_cloudDensity;

  // Adaptive step size: slightly faster in empty air, finer inside occupied clouds (monotonic forward, zero back-step!)
  float growth = mix(1.018, 1.008, orbitalBlend);
  float geomSum = (pow(growth, float(steps)) - 1.0) / max(growth - 1.0, 1e-4);
  float stepSize = span / geomSum;
  float t = t0 + jitter * stepSize;

  float dummyH, dummyAO;

  for (int i = 0; i < 48; i++) {
    if (i >= steps || t >= t1 || transmittance < 0.015) break;

    vec3 p = u_cameraPos + rayDir * t;
    float hf, lobeAO;
    // Note: evalCloudLayer early-outs at cheap macro FBM before touching worley3D in empty air!
    float dens = sampleCloudDensity(p, u_planetCenter, u_planetRadius, u_altitude, u_time, u_coverage, 2, hf, lobeAO);

    if (dens > 0.003) {
      float subStep = stepSize * 0.80;
      // Secondary 5-step light march toward the sun:
      // Step 0 uses Worley lobe detail (level 1) for crisp 3D Pixar-style spherical dome relief;
      // Steps 1..4 use fast macro density (level 0) for deep cloud-body self-shadowing!
      float lightDepth = 0.0;
      float lStep = mix(15.0, 26.0, orbitalBlend);
      vec3 lp = p + u_lightDir * lStep;
      float densSunNear = sampleCloudDensity(lp, u_planetCenter, u_planetRadius, u_altitude, u_time, u_coverage, 1, dummyH, dummyAO);
      float lobeRelief = clamp(0.55 + (dens - densSunNear) * 2.15, 0.16, 1.42);
      lightDepth += densSunNear * lStep;
      lStep *= 1.45;
      for (int j = 1; j < 5; j++) {
        lp += u_lightDir * lStep;
        lightDepth += sampleCloudDensity(lp, u_planetCenter, u_planetRadius, u_altitude, u_time, u_coverage, 0, dummyH, dummyAO) * lStep;
        lStep *= 1.45;
      }

      // Local time of day at this cloud: the sun's height above its horizon (true up, not the bend).
      vec3 pUp = normalize(p);
      float sunElev = dot(pUp, u_lightDir);
      float dayMask = smoothstep(-0.07, 0.02, sunElev);   // clouds up high still catch the sun just after it sets below
      float skyK = smoothstep(-0.24, 0.28, sunElev);      // light from the sky dome: day, twilight, night
      float dusk = exp(-pow((sunElev + 0.01) / 0.14, 2.0));

      // Beer-Lambert + Multi-Scattering + Powder Effect (1 - exp(-2d)) with rich 3D dome-vs-valley contrast!
      float tau = lightDepth * sigmaS;
      float beer1 = exp(-tau);
      float beer2 = exp(-tau * 0.28) * 0.38; // keeps shadow pockets sculpted powder-blue instead of washed-out white!
      float powder = 1.0 - exp(-2.0 * max(tau, 0.06));
      float powderMod = mix(0.68, 1.12, powder);

      float scatter = max(beer1 * powderMod * phasePrimary * lobeRelief, beer2 * phaseMulti * mix(0.55, 1.05, lobeRelief)) * dayMask;

      // Sunlight colour after the air: cream-white domes by day, gold, then orange and rose at sunset
      vec3 sunCol = vec3(1.36, 1.29, 1.17) * sunTint(max(sunElev, 0.0)) * mix(vec3(1.0), vec3(1.0, 0.86, 1.05), dusk);

      // Powder-blue shadow valleys and undersides (Worley crevice AO); the sky light that fills them follows the
      // local time: blue by day, lilac at dusk, dim moonlit blue at night.
      vec3 ambBot = mix(vec3(0.48, 0.66, 0.86), vec3(0.26, 0.46, 0.74), spaceFactor);
      vec3 ambTop = mix(vec3(0.84, 0.93, 1.02), vec3(0.58, 0.76, 0.98), spaceFactor);
      float verticalAO = mix(0.60, 1.0, smoothstep(0.0, 0.72, hf)) * mix(0.62, 1.0, lobeAO);
      vec3 ambDay = mix(ambBot, ambTop, hf) * mix(vec3(1.0), vec3(0.95, 0.70, 0.86), dusk);
      vec3 ambNight = mix(vec3(0.030, 0.038, 0.066), vec3(0.055, 0.070, 0.120), hf);
      vec3 ambient = mix(ambNight, ambDay, skyK) * verticalAO * mix(0.72, 0.56, spaceFactor);

      vec3 stepRad = (sunCol * scatter * 0.86 + ambient) * dens * sigmaT;

      // Energy-conserving analytical step integration
      float ext = dens * sigmaT;
      float stepT = exp(-ext * subStep);
      vec3 integ = (stepRad - stepRad * stepT) / max(ext, 1e-5);

      float contrib = transmittance * (1.0 - stepT);
      accumLight += transmittance * integ;
      weightedDist += t * contrib;
      weightSum += contrib;
      transmittance *= stepT;
      t += subStep;
    } else {
      t += stepSize * 1.15;
    }
    stepSize *= growth;
  }
}

void main() {
  vec3 rayDir;
  float cosView;
  getViewRay(vUv, u_invProj, u_camWorld, rayDir, cosView);

  float rawDepth = texture(u_depthTex, vUv).r;
  bool isSky = rawDepth >= 0.999995;
  float sceneDist = isSky ? 1e7 : depthToDist(rawDepth, u_near, u_far, cosView);

  vec3 ro = u_cameraPos - u_planetCenter;
  float camDist = length(ro);
  float camAlt = camDist - u_planetRadius;
  float cosSun = dot(rayDir, u_lightDir);

  float spaceFactor = smoothstep(28.0, 90.0, u_altitude);
  float orbitalBlend = smoothstep(24.0, 74.0, u_altitude);

  float cMin = CLOUD_MIN;
  float cMax = CLOUD_MAX;

  // Blue noise dithering of the ray start, moved every frame by the golden ratio. The resolve pass averages
  // ~10 frames (reprojected), so the grain turns into smooth density instead of speckle.
  ivec2 bnCoord = ivec2(gl_FragCoord.xy) & 31;
  float jitter = fract(texelFetch(u_blueNoise, bnCoord, 0).r + float(u_frame & 63) * 0.61803398875);

  vec2 outerHit = raySphere(ro, rayDir, u_planetRadius + cMax);
  vec2 innerHit = raySphere(ro, rayDir, u_planetRadius + cMin);

  // Maximum cloud march horizon distance (scales smoothly with altitude)
  float maxCloudRange = mix(4200.0, max(12000.0, camAlt + TRUE_R * 2.2), smoothstep(10.0, 50.0, u_altitude));
  float tMax = min(sceneDist, maxCloudRange);

  vec3 cloudColor = vec3(0.0);
  float transmittance = 1.0;
  float weightedDist = 0.0;
  float weightSum = 0.0;

  if (outerHit.y > 0.0) {
    if (camAlt < cMin) {
      // Stage 1: Below cumulus deck — enter at innerHit.y, exit at outerHit.y
      float t0 = max(0.0, innerHit.y);
      float t1 = min(outerHit.y, tMax);
      if (t1 > t0) {
        int steps = int(mix(38.0, 44.0, clamp((t1 - t0) / 1400.0, 0.0, 1.0)));
        marchCloudInterval(t0, t1, steps, jitter, ro, rayDir, cosSun, spaceFactor, orbitalBlend, cloudColor, transmittance, weightedDist, weightSum);
      }
    } else if (camAlt <= cMax) {
      // Flying right inside the volumetric cumulus cloud layer!
      if (innerHit.x > 0.0) {
        float t1 = min(innerHit.x, tMax);
        marchCloudInterval(0.0, t1, 34, jitter, ro, rayDir, cosSun, spaceFactor, orbitalBlend, cloudColor, transmittance, weightedDist, weightSum);
        // Grazing past inner sphere without hitting Earth -> far side of cloud shell
        if (transmittance > 0.02 && innerHit.y < tMax) {
          float t2 = max(innerHit.y, 0.0);
          float t3 = min(outerHit.y, tMax);
          marchCloudInterval(t2, t3, 20, jitter, ro, rayDir, cosSun, spaceFactor, orbitalBlend, cloudColor, transmittance, weightedDist, weightSum);
        }
      } else {
        float t1 = min(outerHit.y, tMax);
        marchCloudInterval(0.0, t1, 40, jitter, ro, rayDir, cosSun, spaceFactor, orbitalBlend, cloudColor, transmittance, weightedDist, weightSum);
      }
    } else {
      // Stage 2 / 3 / 4: Above cloud layer (Stratosphere carpet -> Mesosphere -> Planetary Orbit!)
      float tEnter = max(0.0, outerHit.x);
      if (tEnter < tMax) {
        int mainSteps = int(mix(44.0, 34.0, orbitalBlend));
        if (innerHit.x > 0.0) {
          float tExitFront = min(innerHit.x, tMax);
          marchCloudInterval(tEnter, tExitFront, mainSteps, jitter, ro, rayDir, cosSun, spaceFactor, orbitalBlend, cloudColor, transmittance, weightedDist, weightSum);
          // Limb rays grazing Earth's silhouette pass through the far side of the spherical shell too
          if (transmittance > 0.02 && isSky && innerHit.y < tMax) {
            marchCloudInterval(innerHit.y, min(outerHit.y, tMax), 16, jitter, ro, rayDir, cosSun, spaceFactor, orbitalBlend, cloudColor, transmittance, weightedDist, weightSum);
          }
        } else {
          marchCloudInterval(tEnter, min(outerHit.y, tMax), mainSteps, jitter, ro, rayDir, cosSun, spaceFactor, orbitalBlend, cloudColor, transmittance, weightedDist, weightSum);
        }
      }
    }
  }

  // Gentle distance aerial fade for far horizon clouds in Troposphere & Stratosphere so they melt into the horizon cleanly
  if (weightSum > 0.001 && spaceFactor < 0.95) {
    float avgDist = weightedDist / weightSum;
    float fadeStart = mix(1600.0, 4800.0, smoothstep(8.0, 35.0, u_altitude));
    float fadeEnd = mix(4000.0, 10500.0, smoothstep(8.0, 35.0, u_altitude));
    float horFade = smoothstep(fadeStart, fadeEnd, avgDist) * (1.0 - spaceFactor);
    vec3 hazeDay = mix(vec3(0.68, 0.91, 0.98), vec3(0.38, 0.78, 0.96), smoothstep(10.0, 35.0, u_altitude));
    float eCam = dot(normalize(u_cameraPos), u_lightDir);
    vec3 horHaze = mix(vec3(0.62, 0.46, 0.52), hazeDay, smoothstep(0.02, 0.30, eCam));     // dusk: rose-grey
    horHaze = mix(vec3(0.018, 0.026, 0.050), horHaze, smoothstep(-0.20, -0.01, eCam));     // night: deep blue
    // Fade distant cloud edges gracefully into horizon air
    float fadeAmt = horFade * 0.72;
    cloudColor = mix(cloudColor, horHaze * (1.0 - transmittance), fadeAmt);
    transmittance = mix(transmittance, 1.0, horFade * 0.45);
    cloudColor *= 1.0 - horFade * 0.45;
  }

  // High-altitude silky cirrus wisps (blended behind foreground cumulus when looking up, in front when above)
  vec4 cirrus = evalCirrus(ro, rayDir, tMax, cosSun);
  if (cirrus.a > 0.001) {
    if (camAlt < CIRRUS_ALT) {
      cloudColor += cirrus.rgb * transmittance;
      transmittance *= (1.0 - cirrus.a);
    } else {
      cloudColor = cirrus.rgb + cloudColor * (1.0 - cirrus.a);
      transmittance *= (1.0 - cirrus.a);
    }
  }

  // Localized Troposphere crepuscular light shafts (Refs 1 & 2!)
  vec3 shafts = evalLightShafts(ro, rayDir, tMax, jitter, cosSun);
  cloudColor += shafts * mix(0.35, 1.0, transmittance) * (isSky ? 1.0 : 0.45);

  fragColor = vec4(cloudColor, clamp(transmittance, 0.0, 1.0));
}
`;

// ---------- PASS 2b: Half-res temporal resolve of the clouds ----------
// Each pixel's clouds sit somewhere along its ray (usually near the middle of the cloud shell, or in front of the
// geometry). Find where that point was on screen last frame, take last frame's result there, clamp it to the range
// of this frame's neighbours (so moving edges don't ghost) and blend. Averages the per-frame jitter into smooth clouds.
const RESOLVE_FS = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D u_cur;
uniform sampler2D u_hist;
uniform sampler2D u_depthTex;
uniform vec2 u_texel;
uniform mat4 u_invProj;
uniform mat4 u_camWorld;
uniform mat4 u_prevViewProj;
uniform vec3 u_cameraPos;
uniform vec3 u_planetCenter;
uniform float u_planetRadius;
uniform float u_near;
uniform float u_far;
uniform float u_blend;

${GLSL_COMMON}

void main() {
  vec4 cur = texture(u_cur, vUv);
  if (u_blend <= 0.0) { fragColor = cur; return; }

  float rawDepth = texture(u_depthTex, vUv).r;
  bool curIsSky = rawDepth >= 0.999995;
  vec4 lo = cur, hi = cur;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      if (i == 0 && j == 0) continue;
      vec2 nUv = vUv + vec2(float(i), float(j)) * u_texel;
      if ((texture(u_depthTex, nUv).r >= 0.999995) != curIsSky) continue;
      vec4 c = texture(u_cur, nUv);
      lo = min(lo, c); hi = max(hi, c);
    }
  }

  vec3 rayDir;
  float cosView;
  getViewRay(vUv, u_invProj, u_camWorld, rayDir, cosView);
  float sceneDist = curIsSky ? 1e7 : depthToDist(rawDepth, u_near, u_far, cosView);

  vec3 ro = u_cameraPos - u_planetCenter;
  float shellR = u_planetRadius + 190.0;
  vec2 hit = raySphere(ro, rayDir, shellR);
  float t = length(ro) < shellR ? hit.y : hit.x;
  if (t <= 0.0) t = 4000.0;
  t = min(t, sceneDist);

  vec4 prevClip = u_prevViewProj * vec4(u_cameraPos + rayDir * t, 1.0);
  vec2 prevUv = prevClip.xy / prevClip.w * 0.5 + 0.5;
  bool valid = prevClip.w > 0.0 && all(greaterThanEqual(prevUv, vec2(0.0))) && all(lessThanEqual(prevUv, vec2(1.0)));
  if (!valid) { fragColor = cur; return; }

  vec4 hist = clamp(texture(u_hist, prevUv), lo, hi);
  fragColor = mix(cur, hist, u_blend);
}
`;

// ---------- PASS 3: Full-Resolution Atmospheric Scattering, Bilateral Upsample, Stars & Tone Mapping ----------
const COMPOSITE_FS = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D u_sceneTex;
uniform sampler2D u_depthTex;
uniform sampler2D u_volTex;
uniform vec2 u_volTexel;
uniform mat4 u_invProj;
uniform mat4 u_camWorld;
uniform vec3 u_cameraPos;
uniform vec3 u_planetCenter;
uniform float u_planetRadius;
uniform vec3 u_lightDir;
uniform float u_altitude;     // Real-Earth equivalent km (0..160+)
uniform float u_camAlt;       // Game world altitude in metres
uniform float u_time;
uniform float u_near;
uniform float u_far;
uniform float u_exposure;
uniform float u_coverage;
uniform float u_lightShafts;
uniform float u_cloudShadows;
uniform vec3 u_moonPos;       // world position of the Moon's centre (the world spins with the Earth)
uniform float u_moonRadius;
uniform mat3 u_moonFrame;     // world -> Moon's own axes (it always shows the Earth one face)
uniform sampler2D u_moonMap;  // height and brightness of the real ground (moonView.js), so the disc is the place you can fly to
uniform float u_moonMapOn;    // 0 until the map is ready
uniform mat3 u_starRot;       // world -> inertial (the stars turn with the sky)
uniform float u_sunAngR;      // the Sun's angular radius
uniform float u_eclipseCam;   // share of the Sun hidden by the Moon, seen from the camera
uniform float u_eclipseAir;   // the same for the air and the land around the camera: 0 from space, where the Moon's shadow on the camera is not one on the Earth
uniform float u_eclipseOn;    // 1 when an eclipse is possible anywhere this frame (gates the per-pixel test)
uniform float u_storm;        // 0..1 local storm-front atmosphere darkening around supercell corridors
uniform float u_boltFlash;    // 0..1 brief atmospheric sheet-lightning bounce

${GLSL_COMMON}

// Physical Rayleigh + Mie + Chappuis Ozone scattering constants scaled to our tiny Earth's H_R = 230 m.
const float H_R = 230.0;
const float H_M = 58.0;
const vec3 BETA_R = vec3(1.85e-4, 4.75e-4, 11.8e-4);  // 1/lambda^4 blue sky + glowing cyan-blue orbital rim
const vec3 BETA_M = vec3(1.6e-4);                      // Aerosols: warm golden halo & bright horizon
const vec3 BETA_O = vec3(0.45e-4, 1.35e-4, 0.06e-4);  // Stratosphere Chappuis ozone tint -> deep royal indigo!

float phaseR(float mu) {
  return (3.0 / (16.0 * PI)) * (1.0 + mu * mu);
}
float phaseM(float mu, float g) {
  float g2 = g * g;
  return (3.0 / (8.0 * PI)) * ((1.0 - g2) * (1.0 + mu * mu)) / ((2.0 + g2) * pow(max(1e-4, 1.0 + g2 - 2.0 * g * mu), 1.5));
}

// Optical depth along ray from p toward sun (4 numerical steps + soft planetary terminator shadow).
void sunOpticalDepth(vec3 p, vec3 sunDir, float planetRadius, out vec3 od, out float shadow) {
  vec2 planetHit = raySphere(p, sunDir, planetRadius * 0.992);
  // Soft terminator transition instead of harsh binary cutoff
  if (planetHit.y > 0.0 && planetHit.x > 0.0) {
    vec3 closest = p + sunDir * max(0.0, -dot(p, sunDir));
    float penumbra = (length(closest) - planetRadius * 0.985) / (planetRadius * 0.025);
    shadow = smoothstep(0.0, 1.0, penumbra);
  } else {
    shadow = 1.0;
  }

  vec2 atmoHit = raySphere(p, sunDir, planetRadius + ATMO_MAX_H);
  float tEnd = max(0.0, atmoHit.y);
  float dt = tEnd * 0.25;
  float odR = 0.0, odM = 0.0, odO = 0.0;

  for (int i = 0; i < 4; i++) {
    vec3 sp = p + sunDir * ((float(i) + 0.5) * dt);
    float h = max(0.0, length(sp) - planetRadius);
    odR += exp(-h / H_R) * dt;
    odM += exp(-h / H_M) * dt;
    odO += max(0.0, 1.0 - abs(h - 460.0) / 280.0) * dt;
  }
  od = BETA_R * odR + BETA_M * 1.1 * odM + BETA_O * odO;
}

// Single-scattering Rayleigh & Mie integral along view ray [t0, t1] inside the spherical atmosphere.
void integrateAtmosphere(
  vec3 ro,
  vec3 rayDir,
  float tMax,
  bool isSky,
  out vec3 inScatter,
  out vec3 transmittance
) {
  inScatter = vec3(0.0);
  transmittance = vec3(1.0);

  vec2 atmoHit = raySphere(ro, rayDir, u_planetRadius + ATMO_MAX_H);
  if (atmoHit.y <= 0.0) return;

  float t0 = max(0.0, atmoHit.x);
  float t1 = min(atmoHit.y, tMax);
  if (t1 <= t0) return;

  int STEPS = isSky ? 10 : 6;
  float dt = (t1 - t0) / float(STEPS);
  float mu = dot(rayDir, u_lightDir);
  float pR = phaseR(mu);
  float pM = phaseM(mu, 0.78);

  vec3 sumR = vec3(0.0);
  vec3 sumM = vec3(0.0);
  float viewOdR = 0.0, viewOdM = 0.0, viewOdO = 0.0;

  for (int i = 0; i < 10; i++) {
    if (i >= STEPS) break;
    float t = t0 + (float(i) + 0.5) * dt;
    vec3 p = ro + rayDir * t;
    float h = max(0.0, length(p) - u_planetRadius);

    float dR = exp(-h / H_R) * dt;
    float dM = exp(-h / H_M) * dt;
    float dO = max(0.0, 1.0 - abs(h - 460.0) / 280.0) * dt;

    viewOdR += dR;
    viewOdM += dM;
    viewOdO += dO;

    vec3 sunOd;
    float sunShad;
    sunOpticalDepth(p, u_lightDir, u_planetRadius, sunOd, sunShad);

    vec3 viewOd = BETA_R * viewOdR + BETA_M * 1.1 * viewOdM + BETA_O * viewOdO;
    vec3 atten = exp(-(viewOd + sunOd));

    // Gentle night-side ambient Rayleigh floor so dark limb never turns muddy
    float lit = mix(0.04, 1.0, sunShad);
    sumR += atten * dR * lit;
    sumM += atten * dM * sunShad;
  }

  vec3 sunRadiance = vec3(24.0, 23.2, 21.8);
  inScatter = (sumR * BETA_R * pR + sumM * BETA_M * pM * 0.85) * sunRadiance;
  transmittance = exp(-(BETA_R * viewOdR + BETA_M * 1.1 * viewOdM + BETA_O * viewOdO));
}

// Unified seamless translucent spherical atmospheric envelope around Earth in Stages 3 & 4 (Refs 4 & 5!).
// Zero seam discontinuity: smooth electric-cyan inner limb -> translucent bubble shell -> velvety outer blue aura.
vec3 evalOrbitalEnvelope(vec3 ro, vec3 rayDir, float tMax, bool isSky) {
  float orbitVis = smoothstep(26.0, 72.0, u_altitude);
  if (orbitVis <= 0.005) return vec3(0.0);

  // Ref 5 outer crystalline bubble-shell sheen intensifies smoothly in full Low Earth Orbit
  float leoBubble = smoothstep(82.0, 135.0, u_altitude);

  if (isSky) {
    vec2 haloHit = raySphere(ro, rayDir, u_planetRadius + ATMO_MAX_H);
    if (haloHit.y <= 0.0) return vec3(0.0);

    float tClosest = clamp(-dot(ro, rayDir), max(0.0, haloHit.x), haloHit.y);
    vec3 pClosest = ro + rayDir * tClosest;
    float h = max(0.0, length(pClosest) - u_planetRadius);

    // Sun illumination wrap (smoothly bright all around sunlit hemisphere, soft blue glow around dark limb)
    float limbE = dot(normalize(pClosest), u_lightDir);
    float sunLimb = smoothstep(-0.30, 0.25, limbE);
    float limbLit = mix(0.05, 1.0, sunLimb);
    float termGlow = exp(-pow((limbE + 0.04) / 0.12, 2.0));   // red-orange band where it is sunset on the limb

    float uEnv = h / ATMO_ENV_H;

    // 1. Bright electric cyan inner limb right off Earth's surface (Ref 4 & Ref 5)
    float innerGlow = exp(-uEnv * 3.2) * 0.92;
    // 2. Smooth translucent atmosphere body filling 0..ATMO_ENV_H and feathering seamlessly past it (ZERO hard edge!)
    float shellBody = exp(-uEnv * uEnv * 1.15) * 0.34;
    // 3. Delicate crystalline spherical bubble edge right around uEnv = 0.90 (Ref 5 iconic translucent envelope!)
    float bubbleEdge = exp(-pow((uEnv - 0.90) / 0.095, 2.0)) * (0.12 + 0.42 * leoBubble);
    // 4. Soft velvety blue outer corona fading smoothly to 0 by ATMO_MAX_H
    float outerFade = 1.0 - smoothstep(ATMO_ENV_H * 0.62, ATMO_MAX_H, h);
    float outerGlow = exp(-max(0.0, uEnv - 0.65) * 2.8) * 0.20 * outerFade;

    vec3 cyanInner = vec3(0.36, 0.86, 1.12);
    vec3 skyMid    = vec3(0.18, 0.62, 1.04);
    vec3 cobaltOut = vec3(0.08, 0.34, 0.82);
    vec3 rimCol = mix(cyanInner, mix(skyMid, cobaltOut, smoothstep(0.65, 1.55, uEnv)), smoothstep(0.12, 0.75, uEnv));

    rimCol = mix(rimCol, vec3(1.10, 0.48, 0.22), termGlow * 0.7);
    return rimCol * (innerGlow + shellBody * outerFade + bubbleEdge + outerGlow) * max(limbLit, termGlow * 0.8) * orbitVis;
  } else {
    // Grazing translucent blue Rayleigh rim over Earth's curved edge (keeps continents vivid & sharp!)
    vec3 hitP = ro + rayDir * tMax;
    vec3 nSurf = normalize(hitP);
    float ndotv = clamp(dot(nSurf, -rayDir), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.6);
    float faceE = dot(nSurf, u_lightDir);
    float sunFace = smoothstep(-0.20, 0.25, faceE);
    vec3 limbTint = mix(vec3(0.16, 0.50, 0.94), vec3(0.36, 0.82, 1.10), fresnel);
    limbTint = mix(limbTint, vec3(1.0, 0.50, 0.25), exp(-pow((faceE + 0.02) / 0.12, 2.0)) * 0.6);
    return limbTint * fresnel * 0.68 * mix(0.04, 1.0, sunFace) * orbitVis;
  }
}

// Crisp, clean, full-resolution procedural multi-layer pinpoint stars (Refs 4 & 5: pure jet-black space with sharp stars!).
vec3 evalStarfield(vec3 dir, float spaceVis) {
  if (spaceVis <= 0.005) return vec3(0.0);
  vec3 stars = vec3(0.0);

  // 3 clean angular scales: crisp hero stars, medium stars, fine background pinpoints
  for (int layer = 0; layer < 3; layer++) {
    float scale = (layer == 0) ? 95.0 : (layer == 1 ? 185.0 : 320.0);
    float thresh = (layer == 0) ? 0.9945 : (layer == 1 ? 0.989 : 0.982);
    float maxRad = (layer == 0) ? 0.22 : (layer == 1 ? 0.17 : 0.13);

    vec3 p = dir * scale;
    vec3 cell = floor(p);
    vec3 f = fract(p);

    vec3 rnd = hash33(cell + float(layer) * 73.1);
    float exists = step(thresh, rnd.x);
    if (exists > 0.5) {
      vec3 starPos = 0.22 + 0.56 * hash33(cell + 19.7 + float(layer) * 41.3);
      float d = length(f - starPos);
      float core = smoothstep(maxRad, 0.0, d);
      core = pow(core, 2.2);

      float twinkleRate = 1.8 + rnd.y * 3.5;
      float twinkle = 0.88 + 0.12 * sin(u_time * twinkleRate + rnd.z * 50.0);
      float mag = mix(0.65, 2.8, pow(rnd.y, 2.0)) * (layer == 0 ? 1.8 : (layer == 1 ? 1.1 : 0.55));

      vec3 starCol = mix(vec3(0.80, 0.90, 1.0), vec3(1.0, 0.94, 0.84), rnd.z);
      stars += starCol * core * mag * twinkle;
    }
  }

  return stars * spaceVis;
}

// The Moon: a sphere lit by the Sun, so its phases come by themselves. Dark maria and soft craters sit on the face
// that always points at the Earth; Earthshine (sunlight bounced off the Earth's day side) lights its night side
// a little; in a lunar eclipse the Earth's shadow turns it dim copper (sunsets all round the Earth light it).
// Returns premultiplied colour and coverage.
vec4 evalMoon(vec3 rayDir) {
  vec3 oc = u_cameraPos - u_moonPos;
  float tC = -dot(oc, rayDir);
  if (tC <= 0.0) return vec4(0.0);
  float dC = length(oc + rayDir * tC);
  float edge = max(u_moonRadius * 0.012, tC * 0.0012);      // about a pixel, for a soft round edge
  float cover = 1.0 - smoothstep(u_moonRadius - edge, u_moonRadius + edge, dC);
  if (cover <= 0.0) return vec4(0.0);

  vec2 hit = raySphere(oc, rayDir, u_moonRadius);
  float tHit = hit.y > 0.0 ? max(hit.x, 0.0) : tC;
  vec3 P = oc + rayDir * tHit;
  vec3 n = normalize(P);
  vec3 ln = u_moonFrame * n;

  // Surface: highlands, dark maria on the near side, craters with bright rims.
  float maria = smoothstep(0.50, 0.64, fbm3(ln * 1.9 + vec3(3.1, 1.7, 0.4))) * smoothstep(-0.2, 0.5, ln.x);
  float cw = worley3D(ln * 4.2 + 7.0);
  float cw2 = worley3D(ln * 9.5 + 2.0);
  float bowl = (1.0 - smoothstep(0.0, 0.32, cw)) * 0.7 + (1.0 - smoothstep(0.0, 0.26, cw2)) * 0.35;
  float rim = smoothstep(0.30, 0.37, cw) * (1.0 - smoothstep(0.37, 0.46, cw));
  float alb = (0.66 - 0.25 * maria + 0.07 * (vnoise3D(ln * 16.0) - 0.5)) * (1.0 - 0.16 * bowl + 0.14 * rim);
  if (u_moonMapOn > 0.0) alb = mix(alb, texture(u_moonMap, vec2(atan(-ln.z, ln.x) / (2.0 * PI) + 0.5, asin(clamp(ln.y, -1.0, 1.0)) / PI + 0.5)).g, u_moonMapOn);

  // Sunlight (terminator softened a touch for the toy look), the Earth's shadow, Earthshine.
  float ndl = dot(n, u_lightDir);
  float lit = smoothstep(-0.03, 0.08, ndl) * mix(0.35, 1.0, clamp(ndl, 0.0, 1.0));
  vec3 wp = u_moonPos + P;
  float along = dot(wp, u_lightDir);
  float perp = length(wp - u_lightDir * along);
  float shadow = along < 0.0 ? 1.0 - smoothstep(TRUE_R * 0.80, TRUE_R * 1.12, perp) : 0.0;
  vec3 sunL = mix(vec3(1.0), vec3(0.16, 0.055, 0.03), shadow);
  vec3 toEarth = normalize(-u_moonPos);
  float earthPhase = 0.5 + 0.5 * dot(u_lightDir, -toEarth);   // how much of the Earth's day side faces the Moon
  float shine = max(dot(n, toEarth), 0.0) * earthPhase;
  vec3 col = alb * (vec3(1.05, 1.0, 0.94) * lit * sunL * 1.35 + vec3(0.30, 0.42, 0.62) * shine * 0.07);
  return vec4(col * cover, cover);
}

// Sun disc + warm golden corona + delicate Stratosphere radial light shafts (Ref 3!).
vec3 evalSunAndRays(vec3 rayDir, vec3 up, vec3 atmoT, float spaceFactor) {
  float cosSun = dot(rayDir, u_lightDir);
  if (cosSun <= 0.15) return vec3(0.0);

  // Crisp luminous solar disc + warm soft bloom (Ref 3)
  float disc = smoothstep(cos(u_sunAngR * 1.08), cos(u_sunAngR * 0.92), cosSun);
  float innerGlow = pow(max(0.0, cosSun), 120.0) * 1.65;
  float outerCorona = pow(max(0.0, cosSun), 12.0) * mix(0.30, 0.14, spaceFactor);
  float spaceGlint = pow(max(0.0, cosSun), 64.0) * 0.95 * spaceFactor;

  // Low sun: the disc turns orange-red (air path) and its glow spreads wide and warm.
  float eSun = dot(up, u_lightDir);
  float lowSun = (1.0 - smoothstep(0.02, 0.30, eSun)) * (1.0 - spaceFactor);
  outerCorona *= 1.0 + 2.2 * lowSun;
  vec3 sunCol = mix(vec3(1.08, 0.98, 0.78) * sunTint(max(eSun, 0.0)), vec3(1.02, 1.00, 0.96), spaceFactor);
  vec3 glowCol = mix(sunCol, vec3(1.25, 0.55, 0.22), lowSun * 0.6);
  // A solar eclipse dims the glow; in totality the pearly corona shows round the black Moon (only from far off, not when the Moon is the ground beneath you).
  float farMoon = smoothstep(20000.0, 32000.0, length(u_moonPos - u_cameraPos));
  float cover = 1.0 - mix(1.0, 0.97, farMoon) * u_eclipseCam;
  vec3 res = (sunCol * disc * mix(9.0, 4.0, lowSun) + glowCol * (innerGlow + outerCorona + spaceGlint) * cover) * mix(atmoT, vec3(1.0), spaceFactor * 0.65 + lowSun * 0.5);
  // Below this place's horizon the sun is hidden by the Earth (from space it shows wherever the planet doesn't block it).
  res *= mix(smoothstep(-0.06, 0.0, eSun), 1.0, spaceFactor);
  float ang = acos(clamp(cosSun, -1.0, 1.0));
  res += vec3(0.95, 0.97, 1.0) * farMoon * exp(-max(ang - u_sunAngR, 0.0) / (u_sunAngR * 0.9)) * smoothstep(0.85, 1.0, u_eclipseCam) * 1.6;

  // Ref 3 signature: soft, warm, delicate golden-cream sunbeams fanning downward from the sun toward Earth's horizon!
  float stratBeamFactor = smoothstep(6.0, 15.0, u_altitude) * (1.0 - smoothstep(32.0, 58.0, u_altitude));
  if (stratBeamFactor > 0.01 && u_lightShafts > 0.001 && cosSun > 0.42) {
    vec3 refUp = abs(u_lightDir.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 sRight = normalize(cross(refUp, u_lightDir));
    vec3 sUp = cross(u_lightDir, sRight);
    vec3 delta = rayDir - u_lightDir * cosSun;
    float ang = atan(dot(delta, sUp), dot(delta, sRight));

    // Organic soft multi-frequency rays (delicate translucent beams, NOT hard white stripes!)
    float r1 = 0.5 + 0.5 * sin(ang * 13.0 + 0.6);
    float r2 = 0.5 + 0.5 * sin(ang * 23.0 - 1.4 + u_time * 0.05);
    float r3 = 0.5 + 0.5 * sin(ang * 7.0 + 2.2);
    float rays = pow(r1 * 0.52 + r2 * 0.28 + r3 * 0.20, 2.2);

    // Fan smoothly downward toward the horizon/clouds below the sun (matching Ref 3!)
    float downward = smoothstep(0.14, -0.45, dot(normalize(delta + vec3(1e-5)), up));
    float radialFade = pow(max(0.0, cosSun), 5.6) * (1.0 - smoothstep(0.996, 0.9994, cosSun));
    res += sunCol * vec3(1.10, 1.04, 0.88) * rays * radialFade * mix(0.08, 1.0, downward) * stratBeamFactor * u_lightShafts * 0.34;
  }

  return res;
}

// Continuous sub-pixel 3x3 Gaussian depth-aware bilateral upsampling of half-res volumetric buffer onto full-res scene depth.
// Eliminates both blue-noise dithering grain AND 2x2 half-res texel stepping while preserving crisp biplane/hoop/horizon edges!
vec4 upsampleVolumetrics(vec2 uv, float fullDist, bool fullIsSky, vec3 rayDir, float cosView) {
  vec2 volPos = uv / u_volTexel;
  vec2 centerCoord = floor(volPos) + 0.5;
  vec4 accum = vec4(0.0);
  float wSum = 0.0;

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 tapPos = centerCoord + vec2(float(i), float(j));
      vec2 diff = tapPos - volPos;
      float spatialW = exp(-dot(diff, diff) * 1.15);
      vec2 tapUv = clamp(tapPos * u_volTexel, u_volTexel * 0.5, 1.0 - u_volTexel * 0.5);

      float tapRaw = texture(u_depthTex, tapUv).r;
      bool tapIsSky = tapRaw >= 0.999995;

      float depthW;
      if (fullIsSky && tapIsSky) {
        depthW = 1.0;
      } else if (fullIsSky != tapIsSky) {
        // Hard silhouette boundary (biplane/hoop/horizon vs sky) -> prevent any cloud bleed or halo!
        depthW = 0.00005;
      } else {
        float tapDist = depthToDist(tapRaw, u_near, u_far, cosView);
        float relDiff = abs(fullDist - tapDist) / max(fullDist, 10.0);
        depthW = exp(-relDiff * 24.0);
      }

      float w = spatialW * depthW;
      accum += texture(u_volTex, tapUv) * w;
      wSum += w;
    }
  }

  // Thin silhouette protection (biplane struts, distant hoops, and horizon tree lines against bright clouds)
  if (!fullIsSky && wSum < 0.05) {
    if (fullDist < 380.0 || (u_camAlt < 380.0 && fullDist < 2200.0)) return vec4(0.0, 0.0, 0.0, 1.0);
    return texture(u_volTex, uv);
  }
  return accum / max(wSum, 1e-5);
}

// Exact match to Three.js r187 NeutralToneMapping so toy-planet colors stay 100% faithful.
vec3 neutralToneMapping(vec3 color, float exposure) {
  const float StartCompression = 0.8 - 0.04;
  const float Desaturation = 0.15;
  color *= exposure;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < StartCompression) return color;
  float d = 1.0 - StartCompression;
  float newPeak = 1.0 - d * d / (peak + d - StartCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (Desaturation * (peak - newPeak) + 1.0);
  return mix(color, vec3(newPeak), g);
}

vec3 linearToSRGB(vec3 c) {
  c = max(c, vec3(0.0));
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  vec3 rayDir;
  float cosView;
  getViewRay(vUv, u_invProj, u_camWorld, rayDir, cosView);

  vec4 sceneTex = texture(u_sceneTex, vUv);
  float rawDepth = texture(u_depthTex, vUv).r;
  bool isSky = rawDepth >= 0.999995;
  float sceneDist = isSky ? 1e7 : depthToDist(rawDepth, u_near, u_far, cosView);

  vec3 ro = u_cameraPos - u_planetCenter;
  vec3 camUp = normalize(ro);
  float spaceFactor = smoothstep(28.0, 90.0, u_altitude);

  // 1. Bilateral depth-aware upsample of half-res volumetric clouds & crepuscular shafts
  vec4 vol = upsampleVolumetrics(vUv, sceneDist, isSky, rayDir, cosView);
  // Ball convexity guard: when both camera and geometry hit lie strictly beneath the cumulus floor (115 m),
  // no volumetric cloud can physically stand in front of that pixel — strip any half-res silhouette bleed.
  if (!isSky && vol.a < 0.999 && length(ro) < u_planetRadius + 113.0 && length(ro + rayDir * sceneDist) < u_planetRadius + 113.0) {
    vol = vec4(0.0, 0.0, 0.0, 1.0);
  }
  vec3 cloudRad = vol.rgb;
  float cloudT = clamp(vol.a, 0.0, 1.0);
  // The Moon's shadow falls on the clouds too (taken where the ray crosses the middle of the cloud layer).
  if (u_eclipseOn > 0.5 && cloudT < 0.999) {
    vec2 cHit = raySphere(ro, rayDir, u_planetRadius + 190.0);
    float tc = length(ro) < u_planetRadius + 190.0 ? cHit.y : cHit.x;
    if (tc > 0.0) {
      vec3 cp = u_cameraPos + rayDir * min(tc, sceneDist);
      cloudRad *= 1.0 - 0.9 * eclipseFrac(cp, u_lightDir, u_moonPos, u_moonRadius, u_sunAngR);
    }
  }

  // 2. Physically-based spherical Rayleigh + Mie + Ozone atmospheric scattering
  vec3 atmoIn, atmoT;
  integrateAtmosphere(ro, rayDir, sceneDist, isSky, atmoIn, atmoT);

  // 3. Stage-tuned deep sky richness:
  //    - Troposphere (Refs 1-2): vibrant cerulean-cyan sky & luminous pale turquoise horizon
  //    - Stratosphere (Ref 3): deep royal navy-indigo zenith transitioning to electric cyan curved horizon
  //    - Mesosphere / Orbit (Refs 4-5): pitch-black space vacuum with luminous blue Rayleigh limb
  float elev = dot(rayDir, camUp);
  float tropo = 1.0 - smoothstep(10.0, 26.0, u_altitude);
  float strato = smoothstep(8.0, 22.0, u_altitude) * (1.0 - smoothstep(32.0, 60.0, u_altitude));

  vec3 finalLin;

  if (isSky) {
    // Artistic sky palette layered cleanly with physical scattering to match Refs 1-5!
    vec3 skyBase = atmoIn;
    if (tropo > 0.001) {
      // Refs 1 & 2: vivid sunny cerulean-cyan overhead -> luminous pale aqua-cream horizon
      vec3 tropoZen = vec3(0.032, 0.36, 0.72);
      vec3 tropoHor = vec3(0.46, 0.86, 0.93);
      vec3 tropoGrad = mix(tropoHor, tropoZen, pow(clamp(elev, 0.0, 1.0), 0.52));
      skyBase = mix(skyBase, skyBase * 0.42 + tropoGrad * 0.78, tropo * 0.88);
    }
    if (strato > 0.001) {
      // Ref 3: deep midnight navy-indigo zenith -> rich cobalt -> glowing electric cyan curved horizon!
      vec3 stratZen = vec3(0.0025, 0.016, 0.068);
      vec3 stratMid = vec3(0.012, 0.11, 0.34);
      vec3 stratHor = vec3(0.22, 0.78, 0.98);
      float e = clamp(elev + 0.22, 0.0, 1.0);
      vec3 sGrad = mix(stratHor, mix(stratMid, stratZen, smoothstep(0.14, 0.56, e)), smoothstep(0.0, 0.30, e));
      skyBase = mix(skyBase, atmoIn * 0.25 + sGrad * 0.94, strato * 0.90);
    }

    // ---- Time of day at the camera: the sine of the sun's height above the horizon here (true up). ----
    // skyBase so far is the daytime sky. Blend it with twilight and night skies by the local sun.
    float eCam = dot(normalize(u_cameraPos), u_lightDir);
    float dayW = smoothstep(0.03, 0.34, eCam);      // full daylight sky
    float twW = smoothstep(-0.21, -0.02, eCam);     // twilight glow; 0 = deep night
    float depth = smoothstep(-0.02, -0.19, eCam);   // 0 at sunset, 1 when the sun is deep below
    vec3 sunH = u_lightDir - camUp * dot(u_lightDir, camUp);
    sunH = dot(sunH, sunH) > 1e-8 ? normalize(sunH) : vec3(0.0);
    vec3 rayH = rayDir - camUp * elev;
    float rl = length(rayH);
    float az = rl > 1e-4 ? dot(rayH / rl, sunH) : 0.0;   // +1 toward the sun's side of the sky, -1 away
    float e0 = max(elev, 0.0);

    // Sunset and sunrise: orange glow along the horizon under the sun, peach above it, blue-violet overhead;
    // on the far side Earth's shadow (grey-blue) rises along the horizon with the pink Belt of Venus above it.
    vec3 glowC = mix(vec3(1.35, 0.58, 0.20), vec3(0.70, 0.20, 0.16), depth);
    vec3 peachC = mix(vec3(1.00, 0.66, 0.56), vec3(0.40, 0.22, 0.36), depth);
    vec3 zenC = mix(vec3(0.17, 0.27, 0.56), vec3(0.030, 0.050, 0.140), depth);
    vec3 shadowC = mix(vec3(0.20, 0.25, 0.42), vec3(0.025, 0.035, 0.075), depth);
    vec3 beltC = vec3(0.80, 0.52, 0.64) * (1.0 - 0.85 * depth);
    float beltK = exp(-pow((elev - 0.09) / 0.07, 2.0));
    float sunSide = pow(0.5 + 0.5 * az, 2.0);
    vec3 sunSky = mix(zenC, mix(peachC, glowC, exp(-e0 * 18.0)), exp(-e0 * 8.0) * mix(0.70, 1.0, sunSide));
    vec3 antiSky = mix(shadowC, zenC, smoothstep(0.0, 0.40, elev)) + beltC * beltK * 0.7;
    vec3 skyTw = mix(antiSky, sunSky, sunSide);
    // Night: deep navy, a little lighter and greener-blue toward the horizon.
    vec3 skyNight = mix(vec3(0.022, 0.034, 0.068), vec3(0.004, 0.007, 0.020), smoothstep(-0.05, 0.55, elev));
    // Golden hour: warm the day sky around the low sun.
    float golden = (1.0 - smoothstep(0.08, 0.40, eCam)) * dayW;
    skyBase += vec3(0.55, 0.28, 0.08) * golden * pow(max(dot(rayDir, u_lightDir), 0.0), 3.0) * exp(-e0 * 3.0);

    vec3 skyLocal = mix(skyNight, skyTw, twW);
    skyLocal = mix(skyLocal, skyBase, dayW);
    // The artistic local sky fades out with height (space shows the physical atmosphere only).
    skyBase = mix(skyBase, skyLocal, 1.0 - spaceFactor);

    // Local supercell storm-front brooding sky & ambient lightning bounce (linear-space calibrated, troposphere only).
    if (u_storm > 0.001) {
      float sAlt = 1.0 - smoothstep(10.0, 28.0, u_altitude);
      vec3 sHor = vec3(0.14, 0.19, 0.28), sMid = vec3(0.055, 0.088, 0.168), sZen = vec3(0.018, 0.034, 0.080);
      float ev = clamp(elev, 0.0, 1.0);
      vec3 sGrad = mix(sHor, mix(sMid, sZen, smoothstep(0.18, 0.72, ev)), smoothstep(0.0, 0.36, ev));
      sGrad *= mix(0.14, 1.0, dayW * 0.76 + twW * 0.24);
      skyBase = mix(skyBase, sGrad, u_storm * sAlt * 0.86);
      skyBase += vec3(0.18, 0.24, 0.44) * u_boltFlash * sAlt * (0.30 + 0.70 * (1.0 - ev)) * 0.52;
    }

    // Pure deep-space black vacuum (Refs 4 & 5)
    vec3 vacuumBg = vec3(0.0008, 0.0014, 0.0032);
    skyBase = mix(skyBase, atmoIn * 0.72, spaceFactor) + vacuumBg * spaceFactor;

    // A solar eclipse darkens the sky around you (deep blue twilight at totality, stars come out).
    skyBase *= 1.0 - 0.93 * u_eclipseAir * u_eclipseAir;

    // Unified seamless translucent spherical atmospheric envelope around Earth (Refs 4 & 5!)
    vec3 orbitalShell = evalOrbitalEnvelope(ro, rayDir, sceneDist, true);

    // Stars naturally fade in as altitude climbs & sky darkens
    float skyLum = dot(skyBase + orbitalShell, vec3(0.299, 0.587, 0.114));
    // From space, or from the ground at night (fading near the horizon where the air is thick).
    float nightStars = max((1.0 - twW * 0.85) * (1.0 - dayW), pow(u_eclipseCam, 6.0)) * smoothstep(-0.02, 0.14, elev);
    float starVis = max(smoothstep(26.0, 62.0, u_altitude), nightStars) / (1.0 + skyLum * 24.0);
    vec3 stars = evalStarfield(u_starRot * rayDir, starVis);

    // Sun disc + corona + Stratosphere radial rays (hazed behind humid storm air)
    vec3 sun = evalSunAndRays(rayDir, camUp, atmoT, spaceFactor) * (1.0 - 0.55 * u_storm * (1.0 - spaceFactor));

    // Composite: deep space + sky + sun behind clouds, then volumetric clouds, then translucent outer orbital atmosphere shell
    // The Moon, behind the air: the sky's own light adds on top, so by day it is a pale ghost, at night bright.
    vec4 moon = evalMoon(rayDir);
    vec3 behindClouds = skyBase + (stars * (1.0 - moon.a) + moon.rgb) * atmoT + sun * (1.0 - moon.a);
    vec3 skyWithClouds = behindClouds * cloudT + cloudRad + orbitalShell * mix(0.30, 1.0, cloudT * 0.5 + 0.5);

    // Preserve transparent scene foreground objects drawn over sky (smoke trail puffs, propeller disc, force arrows!)
    finalLin = sceneTex.rgb + skyWithClouds * (1.0 - sceneTex.a);
  } else {
    // Geometry pixel (biplane, hoops, terrain, ocean, trees, barns)
    vec3 geom = sceneTex.rgb;

    // Handle semi-transparent ocean edges if any pixel has alpha < 1
    if (sceneTex.a < 0.999) {
      vec3 fallbackSky = atmoIn + evalOrbitalEnvelope(ro, rayDir, sceneDist, true);
      geom = geom + fallbackSky * (1.0 - sceneTex.a);
    }

    // 4. Cloud shadows on everything drawn (ground, sea, props, the plane). A shadow takes away the direct sun,
    //    so it is a strong, slightly blue darkening; the air in the shadow scatters less too (see aerialIn).
    float shad = 0.0;
    if (u_cloudShadows > 0.001 && sceneDist > 2.0) {
      vec3 hitPos = u_cameraPos + rayDir * sceneDist;
      shad = computeSurfaceCloudShadow(hitPos, u_planetCenter, u_planetRadius, u_lightDir, u_altitude, u_time, u_coverage);
      float distMask = smoothstep(2.0, 8.0, sceneDist);
      shad *= u_cloudShadows * distMask * mix(0.92, 0.85, spaceFactor);
      vec3 shadowTint = mix(vec3(0.40, 0.48, 0.64), vec3(0.24, 0.36, 0.56), spaceFactor);
      geom = mix(geom, geom * shadowTint, shad);
    }

    // 4b. The Moon's shadow (solar eclipse): a dark spot racing across the Earth, seen from the ground or from space.
    float eclG = 0.0;
    if (u_eclipseOn > 0.5) {
      vec3 hitW = u_cameraPos + rayDir * sceneDist;
      float ecl = eclipseFrac(hitW, u_lightDir, u_moonPos, u_moonRadius, u_sunAngR) * smoothstep(-0.02, 0.1, dot(normalize(hitW), u_lightDir));
      // Seen from high up the penumbra is half the planet wide, so a light curve that follows the eye (steep)
      // makes it read as a dark spot with a soft edge; down low it stays linear, matching the darkened sky.
      float eclLook = mix(ecl, 1.0 - pow(1.0 - ecl, 3.0), smoothstep(1500.0, 6000.0, u_altitude));
      geom *= 1.0 - 0.9 * eclLook * mix(vec3(1.0), vec3(0.95, 0.88, 0.78), eclLook);
      ecl = eclLook;
      shad = max(shad, ecl);
      eclG = ecl;
    }

    // 5. Aerial perspective: crisp nearby (the toy look), haze builds with distance; less of it in cloud shadow.
    float stormH = u_storm * (1.0 - smoothstep(10.0, 28.0, u_altitude));
    float aerialAmt = mix(0.62, 0.28, spaceFactor) * smoothstep(180.0, 1200.0, sceneDist) * (1.0 + 0.42 * stormH);
    vec3 aerialT = mix(vec3(1.0), atmoT, min(0.85, aerialAmt * 0.55));
    vec3 airBase = mix(atmoIn, vec3(0.085, 0.125, 0.21) + vec3(0.15, 0.21, 0.40) * u_boltFlash * 0.42, stormH * 0.78);
    vec3 aerialIn = airBase * mix(0.48, 0.34, spaceFactor) * smoothstep(180.0, 1100.0, sceneDist) * (1.0 + 0.35 * stormH) * (1.0 - 0.4 * shad)
                  * (1.0 - 0.9 * u_eclipseAir * u_eclipseAir) * (1.0 - 0.94 * eclG);   // the air in the Moon's shadow is dark too
    vec3 litGeom = geom * aerialT + aerialIn;

    // 6. Composite volumetric clouds IN FRONT OF geometry (e.g. clouds wrapping Earth from space, or distant hills behind clouds!)
    vec3 withClouds = litGeom * cloudT + cloudRad * (1.0 - 0.94 * eclG);

    // 7. Translucent glowing blue Rayleigh limb envelope over Earth's curved edge in Stages 3 & 4 (Refs 4 & 5!)
    withClouds += evalOrbitalEnvelope(ro, rayDir, sceneDist, false) * (1.0 - 0.94 * eclG);

    finalLin = withClouds;
  }

  // Exact NeutralToneMapping + linear-to-sRGB encoding
  vec3 mapped = neutralToneMapping(finalLin, u_exposure);
  fragColor = vec4(linearToSRGB(mapped), 1.0);
}
`;

export class SkySpacePipeline {
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    // One frame is three renders (scene, clouds, composite). Count them together, so renderer.info.render
    // still reports the whole frame's triangles and draw calls; render() resets it once per frame.
    renderer.info.autoReset = false;
    // Per-place sunlight and sky light for every lit material (must run before the first shader compile).
    installPlanetLight();
    this.enabled = true;

    // The sky follows the space clock (sim/celestial.js): the Earth spins once in 24 min and the Moon goes round
    // in ~62 min. The clock advances with the game's own time (stops in pause, jumps with fast-forward).
    // Default: 21 December, 15:00 at home. ?time=19.5 and ?day=172 in the URL set it; [ and ] step the time
    // (Shift: an hour), \ runs a time-lapse (an hour a second).
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    if (q?.has('time') || q?.has('day')) space.t = tOfClock(q.has('day') ? Number(q.get('day')) : 355, q.has('time') ? Number(q.get('time')) : 15);
    this.clock = {
      get hours() { return homeHours(space.t); },   // solar time at the home field
      get day() { return dayOfYear(space.t); },
      speed: 0,                                      // time-lapse: extra game seconds per real second
    };
    this.sunFromClock = true;   // false: leave world.sunDir alone (set by hand)
    this._sunArr = [0, 0, 0];
    this._moonArr = [0, 0, 0];
    this._lastNow = 0;
    this._lastTimeSec = null;
    this._moonPos = new THREE.Vector3();
    this._moonFrame = new THREE.Matrix3();
    this._starRot = new THREE.Matrix3();
    if (opts.timeKeys !== false && typeof addEventListener === 'function') this._bindTimeKeys();

    this.resolutionScale = opts.resolutionScale ?? 0.5;
    this.coverage = opts.coverage ?? 0.0;
    this.cloudDensity = opts.cloudDensity ?? 1.0;
    this.lightShafts = opts.lightShafts ?? 1.0;
    this.cirrus = opts.cirrus ?? 1.0;
    this.cloudShadows = opts.cloudShadows ?? 1.0;

    this.altMeters = 0;
    this.altKm = 0;
    this.stage = stageForAlt(0);
    this.frame = 0;

    // Detect HDR render target support & MSAA capabilities (WebGL 2.0)
    const canHalfFloat = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
    this.hdrType = canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const maxSamples = renderer.capabilities.maxSamples || 0;
    this.msaaSamples = opts.msaa === false ? 0 : Math.min(4, maxSamples);

    // Blue noise texture for temporal raymarch dithering
    this.blueNoise = createBlueNoiseTexture();

    // Render targets (sized properly in resize())
    this.sceneRT = this._createSceneRT(2, 2);
    this.volRT = this._createVolRT(2, 2);
    // Cloud history for the temporal resolve (ping-pong, same size as volRT)
    this.histRT = [this._createVolRT(2, 2), this._createVolRT(2, 2)];
    this._hist = 0;
    this._histOk = false;
    this._prevViewProj = new THREE.Matrix4();
    this._prevCamPos = new THREE.Vector3();

    // Fullscreen post-processing scenes & ortho camera
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = makeFullscreenTriangle();

    this._invProj = new THREE.Matrix4();
    this._camUp = new THREE.Vector3(0, 1, 0);
    this._planetCenter = new THREE.Vector3();
    this._sunDir = new THREE.Vector3(-0.42, 1, 0.62).normalize();
    this._savedClearColor = new THREE.Color();
    this._skyColA = new THREE.Color();
    this._skyColB = new THREE.Color();
    this._gndColA = new THREE.Color();
    this._gndColB = new THREE.Color();
    this._sunColA = new THREE.Color();
    this._sunColB = new THREE.Color();

    // Pass 2 material: Half-res Volumetric Clouds + Light Shafts + Cirrus
    this.volMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VS,
      fragmentShader: VOLUMETRIC_FS,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        u_depthTex: { value: this.sceneRT.depthTexture },
        u_blueNoise: { value: this.blueNoise },
        u_invProj: { value: this._invProj },
        u_camWorld: { value: new THREE.Matrix4() },
        u_cameraPos: { value: new THREE.Vector3() },
        u_planetCenter: { value: this._planetCenter },
        u_planetRadius: { value: R },
        u_lightDir: { value: this._sunDir },
        u_altitude: { value: 0 },
        u_camAlt: { value: 0 },
        u_time: { value: 0 },
        u_near: { value: 0.4 },
        u_far: { value: 9000 },
        u_frame: { value: 0 },
        u_coverage: { value: this.coverage },
        u_cloudDensity: { value: this.cloudDensity },
        u_lightShafts: { value: this.lightShafts },
        u_cirrus: { value: this.cirrus },
        u_eclipseCam: { value: 0 },
      },
    });
    this.volScene = new THREE.Scene();
    const volQuad = new THREE.Mesh(tri, this.volMat);
    volQuad.frustumCulled = false;
    this.volScene.add(volQuad);

    // Pass 2b material: temporal resolve (reprojected history, neighbourhood clamp)
    this.resolveMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VS,
      fragmentShader: RESOLVE_FS,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        u_cur: { value: this.volRT.texture },
        u_hist: { value: this.histRT[0].texture },
        u_depthTex: { value: this.sceneRT.depthTexture },
        u_texel: { value: new THREE.Vector2(0.5, 0.5) },
        u_invProj: { value: this._invProj },
        u_camWorld: { value: new THREE.Matrix4() },
        u_prevViewProj: { value: this._prevViewProj },
        u_cameraPos: { value: new THREE.Vector3() },
        u_planetCenter: { value: this._planetCenter },
        u_planetRadius: { value: R },
        u_near: { value: 0.4 },
        u_far: { value: 9000 },
        u_blend: { value: 0 },
      },
    });
    this.resolveScene = new THREE.Scene();
    const resolveQuad = new THREE.Mesh(tri, this.resolveMat);
    resolveQuad.frustumCulled = false;
    this.resolveScene.add(resolveQuad);

    // Pass 3 material: Full-res Atmospheric Scattering + Bilateral Upsampling + Stars + Shadows + Tone Mapping
    this.compMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VS,
      fragmentShader: COMPOSITE_FS,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        u_sceneTex: { value: this.sceneRT.texture },
        u_depthTex: { value: this.sceneRT.depthTexture },
        u_volTex: { value: this.volRT.texture },
        u_volTexel: { value: new THREE.Vector2(0.5, 0.5) },
        u_invProj: { value: this._invProj },
        u_camWorld: { value: new THREE.Matrix4() },
        u_cameraPos: { value: new THREE.Vector3() },
        u_planetCenter: { value: this._planetCenter },
        u_planetRadius: { value: R },
        u_lightDir: { value: this._sunDir },
        u_altitude: { value: 0 },
        u_camAlt: { value: 0 },
        u_time: { value: 0 },
        u_near: { value: 0.4 },
        u_far: { value: 9000 },
        u_exposure: { value: renderer.toneMappingExposure || 1.05 },
        u_coverage: { value: this.coverage },
        u_lightShafts: { value: this.lightShafts },
        u_cloudShadows: { value: this.cloudShadows },
        u_moonPos: { value: this._moonPos },
        u_moonRadius: { value: MOON.radius },
        u_moonFrame: { value: this._moonFrame },
        u_moonMap: { value: null },
        u_moonMapOn: { value: 0 },
        u_starRot: { value: this._starRot },
        u_sunAngR: { value: SUN.angularRadius },
        u_eclipseCam: { value: 0 },
        u_eclipseAir: { value: 0 },
        u_eclipseOn: { value: 0 },
        u_storm: { value: 0 },
        u_boltFlash: { value: 0 },
      },
    });
    this.compScene = new THREE.Scene();
    const compQuad = new THREE.Mesh(tri, this.compMat);
    compQuad.frustumCulled = false;
    this.compScene.add(compQuad);

    this._width = 2;
    this._height = 2;
  }

  _createSceneRT(w, h) {
    const depthTex = new THREE.DepthTexture(w, h);
    depthTex.format = THREE.DepthFormat;
    depthTex.type = THREE.UnsignedIntType;
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;
    depthTex.generateMipmaps = false;

    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: this.hdrType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      depthTexture: depthTex,
      samples: this.msaaSamples,
    });
    rt.texture.generateMipmaps = false;
    return rt;
  }

  _createVolRT(w, h) {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: this.hdrType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    rt.texture.generateMipmaps = false;
    return rt;
  }

  resize(cssWidth, cssHeight) {
    const dpr = this.renderer.getPixelRatio();
    const fullW = Math.max(2, Math.floor(cssWidth * dpr));
    const fullH = Math.max(2, Math.floor(cssHeight * dpr));
    const scale = clamp(this.resolutionScale, 0.25, 1.0);
    const volW = Math.max(2, Math.floor(fullW * scale));
    const volH = Math.max(2, Math.floor(fullH * scale));

    if (fullW === this._width && fullH === this._height && volW === this.volRT.width && volH === this.volRT.height) return;
    this._width = fullW;
    this._height = fullH;

    this.sceneRT.setSize(fullW, fullH);
    this.volRT.setSize(volW, volH);
    for (const h of this.histRT) h.setSize(volW, volH);
    this._histOk = false;
    this.compMat.uniforms.u_volTexel.value.set(1 / volW, 1 / volH);
    this.resolveMat.uniforms.u_texel.value.set(1 / volW, 1 / volH);
  }

  // ---------- Time of day (moves the space clock; the Sun, the Earth's spin and the Moon all follow) ----------
  setTime(hours) { space.t = Math.floor(space.t / DAY) * DAY + (((hours % 24) + 24) % 24) / 24 * DAY; this._histOk = false; }
  setDay(day) { space.t = tOfClock(day, this.clock.hours); this._histOk = false; }

  // Solar time where the camera is (or at a world position).
  localTimeAt(pos) {
    const [, lon] = geoOfDir(pos.x, pos.y, pos.z);
    return solarHours(lon, space.t);
  }

  _bindTimeKeys() {
    addEventListener('keydown', e => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey) return;
      if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
        this.setTime(this.clock.hours + (e.code === 'BracketRight' ? 1 : -1) * (e.shiftKey ? 1 : 0.25));
      } else if (e.code === 'Backslash') {
        this.clock.speed = this.clock.speed ? 0 : 60;   // time-lapse: a game hour (60 s) every second
      } else return;
      e.preventDefault();
      this._showClock();
    });
  }

  // A small taped paper label with the time, shown for a moment after the time changes.
  _showClock() {
    if (typeof document === 'undefined') return;
    let el = this._clockEl;
    if (!el) {
      el = this._clockEl = document.createElement('div');
      el.style.cssText = 'position:fixed;left:50%;bottom:92px;transform:translateX(-50%) rotate(-1deg);z-index:50;'
        + 'background:#fbf6e9;color:#3b2f25;padding:7px 16px;border-radius:3px;box-shadow:0 3px 10px rgba(0,0,0,0.25);'
        + "font:20px/1.2 'Patrick Hand',system-ui,sans-serif;pointer-events:none;transition:opacity 0.5s;white-space:nowrap";
      document.body.appendChild(el);
    }
    this._clockShownAt = performance.now();
    this._renderClock();
    el.style.opacity = '1';
  }

  _renderClock() {
    const el = this._clockEl; if (!el) return;
    const here = this._lastCamPos ? this.localTimeAt(this._lastCamPos) : this.clock.hours;
    const e = this._camSunElev ?? 1;
    const icon = e > 0.02 ? '☀' : e > -0.2 ? '🌅' : '🌙';
    el.textContent = `${icon} ${clockText(here)} here · ${clockText(this.clock.hours)} at home${this.clock.speed ? ' · ⏩' : ''}`;
  }

  setResolutionScale(scale) {
    this.resolutionScale = clamp(scale, 0.25, 1.0);
    const dpr = this.renderer.getPixelRatio();
    this.resize(this._width / dpr, this._height / dpr);
  }

  // Space clock: advance with the game's time (timeSec stops in pause and jumps with fast-forward), plus the
  // time-lapse. update() does this; call it earlier in a frame when the camera must ride along with the Moon.
  tick(timeSec) {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    const dt = this._lastNow ? Math.min(0.1, (now - this._lastNow) / 1000) : 0;
    this._lastNow = now;
    const dGame = this._lastTimeSec == null ? 0 : timeSec - this._lastTimeSec;
    this._lastTimeSec = timeSec;
    if (dGame > 0 && dGame < 3 * DAY) space.advance(dGame);
    if (this.clock.speed) space.advance(this.clock.speed * dt);
    this._ticked = true;
  }

  // Update uniforms & altitude-coupled hemisphere/directional lighting.
  update(camera, world, timeSec) {
    camera.updateMatrixWorld();
    const camPos = camera.position;
    const camLen = camPos.length();
    const calt = Math.max(0, camLen - R);
    this.altMeters = calt;
    this.altKm = altToKm(calt / AIR);
    this.stage = stageForAlt(calt / AIR);

    // Sync effective tangent sphere with bend.js so visual horizon aligns to the pixel from ground to orbit!
    const rEff = horizonRadius(calt);
    this._camUp.copy(camPos).divideScalar(Math.max(camLen, 1e-4));
    this._planetCenter.copy(this._camUp).multiplyScalar(R - rEff);

    this._invProj.copy(camera.projectionMatrixInverse);

    // The clock (tick), then the Sun's and the Moon's places in the spinning world.
    if (!this._ticked) this.tick(timeSec);
    this._ticked = false;
    const now = this._lastNow, t = space.t;
    if (this.sunFromClock && world?.sunDir) {
      const s = sunDir(t, this._sunArr);
      world.sunDir.set(s[0], s[1], s[2]);
    }
    const m = moonPos(t, this._moonArr);
    this._moonPos.set(m[0], m[1], m[2]);
    const mf = moonFrame(t), a = spaceOfWorld([1, 0, 0], t), b = spaceOfWorld([0, 1, 0], t), c = spaceOfWorld([0, 0, 1], t);
    this._moonFrame.set(...mf.toEarth, ...mf.north, ...mf.side);
    this._starRot.set(a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]);
    this.eclipse = moonSunHidden([camPos.x, camPos.y, camPos.z], t);
    // Could the Moon's shadow fall anywhere on the Earth? (Sun–Moon angle seen from the Earth's centre)
    const ml = Math.hypot(m[0], m[1], m[2]), sm = Math.acos(Math.min(1, (m[0] * this._sunArr[0] + m[1] * this._sunArr[1] + m[2] * this._sunArr[2]) / ml));
    const eclipseOn = sm < SUN.angularRadius + Math.asin(MOON.radius / ml) + Math.asin(R / ml) + 0.01 ? 1 : 0;
    if (world?.sunDir) this._sunDir.copy(world.sunDir).normalize();
    const eCam = this._camUp.dot(this._sunDir);   // sine of the sun's height here
    this._camSunElev = eCam;
    this._lastCamPos = camPos;
    if (this._clockEl) {
      const age = now - (this._clockShownAt || 0);
      if (this.clock.speed || age < 1800) this._renderClock();
      this._clockEl.style.opacity = this.clock.speed || age < 1800 ? '1' : '0';
    }

    // Big jumps (cuts, presets, teleports) start the cloud history afresh.
    if (this._prevCamPos.distanceTo(camPos) > Math.max(80, calt * 0.3)) this._histOk = false;
    this._prevCamPos.copy(camPos);

    const vu = this.volMat.uniforms;
    vu.u_camWorld.value.copy(camera.matrixWorld);
    vu.u_cameraPos.value.copy(camPos);
    vu.u_planetRadius.value = rEff;
    vu.u_altitude.value = this.altKm;
    vu.u_camAlt.value = calt;
    vu.u_time.value = timeSec;
    vu.u_near.value = camera.near;
    vu.u_far.value = camera.far;
    vu.u_frame.value = this.frame;
    vu.u_coverage.value = this.coverage;
    vu.u_cloudDensity.value = this.cloudDensity;
    vu.u_lightShafts.value = this.lightShafts;
    vu.u_cirrus.value = this.cirrus;
    vu.u_eclipseCam.value = this.eclipse;

    const cu = this.compMat.uniforms;
    cu.u_camWorld.value.copy(camera.matrixWorld);
    cu.u_cameraPos.value.copy(camPos);
    cu.u_planetRadius.value = rEff;
    cu.u_altitude.value = this.altKm;
    cu.u_camAlt.value = calt;
    cu.u_time.value = timeSec;
    cu.u_near.value = camera.near;
    cu.u_far.value = camera.far;
    // Eyes adapt to the dark: open up a little at night near the ground so it stays readable (moonlit, not black).
    const night = (1 - smooth(-0.22, -0.02, eCam)) * (1 - smooth(35, 90, this.altKm));
    cu.u_exposure.value = (this.renderer.toneMappingExposure || 1.05) * (1 + 1.3 * night);

    const ru = this.resolveMat.uniforms;
    ru.u_camWorld.value.copy(camera.matrixWorld);
    ru.u_cameraPos.value.copy(camPos);
    ru.u_planetRadius.value = rEff;
    ru.u_near.value = camera.near;
    ru.u_far.value = camera.far;
    cu.u_coverage.value = this.coverage;
    cu.u_lightShafts.value = this.lightShafts;
    cu.u_cloudShadows.value = this.cloudShadows;
    cu.u_eclipseCam.value = this.eclipse;
    cu.u_eclipseAir.value = this.eclipse * (1 - smooth(400, 1650, calt));   // on the night side of the Moon the Sun is hidden too, but the Earth stays as bright as it was
    cu.u_eclipseOn.value = eclipseOn;
    const storm = standing.clouds.length ? standing.storm : 0;
    const boltFlash = standing.clouds.length ? standing.boltFlash : 0;
    cu.u_storm.value = storm;
    cu.u_boltFlash.value = boltFlash;

    // Altitude-coupled scene lighting: warm filled Troposphere -> deeper Stratosphere -> crisp sunlit Space (cooled & brooded inside a storm corridor)
    if (world?.hemi && world?.light) {
      const kStrat = smooth(10, 35, this.altKm);
      const kSpace = smooth(35, 95, this.altKm);
      const kStorm = storm * (1 - kStrat);
      this._skyColA.set('#dceeff').lerp(this._skyColB.set('#8db4ea'), kStrat).lerp(this._skyColB.set('#7fa8e8'), kSpace);
      if (kStorm > 0.001) this._skyColA.lerp(this._skyColB.set('#6c82a8'), kStorm * 0.78);
      this._gndColA.set('#9cc46a').lerp(this._gndColB.set('#5a80a8'), kSpace);
      if (kStorm > 0.001) this._gndColA.lerp(this._gndColB.set('#344a66'), kStorm * 0.65);
      world.hemi.color.copy(this._skyColA);
      world.hemi.groundColor.copy(this._gndColA);
      world.hemi.intensity = (1.55 - 0.25 * kStrat - 0.35 * kSpace) * (1 - 0.24 * kStorm) + 0.38 * boltFlash * (1 - kStrat);

      this._sunColA.set('#fff3df').lerp(this._sunColB.set('#fffaf2'), kSpace);
      if (kStorm > 0.001) this._sunColA.lerp(this._sunColB.set('#d8e2f6'), kStorm * 0.45);
      world.light.color.copy(this._sunColA);
      world.light.intensity = (2.5 + 0.35 * kSpace) * (1 - 0.26 * kStorm) + 0.32 * boltFlash * (1 - kStrat);
    }
  }

  // Execute 3-pass pipeline: Scene (full-res MSAA HDR + Depth) -> Clouds (50% HDR) -> Composite (full-res to screen).
  render(scene, camera) {
    const r = this.renderer;
    r.info.reset();
    if (!this.enabled) {
      r.setRenderTarget(null);
      r.render(scene, camera);
      return;
    }

    this.frame = (this.frame + 1) | 0;

    // Pass 1: Render 3D scene into full-res MSAA HDR target with transparent clear (0,0,0,0)
    // so transparent smoke trails & propeller discs blend mathematically over the volumetric sky.
    const prevBg = scene.background;
    const prevAlpha = r.getClearAlpha();
    r.getClearColor(this._savedClearColor);

    scene.background = null;
    r.setRenderTarget(this.sceneRT);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    r.render(scene, camera);

    scene.background = prevBg;
    r.setClearColor(this._savedClearColor, prevAlpha);

    // Pass 2: Render half-resolution volumetric clouds, cirrus & crepuscular light shafts
    r.setRenderTarget(this.volRT);
    r.render(this.volScene, this.quadCam);

    // Pass 2b: temporal resolve into the history ping-pong; the composite reads the result.
    const read = this.histRT[this._hist], write = this.histRT[1 - this._hist];
    const ru = this.resolveMat.uniforms;
    ru.u_hist.value = read.texture;
    ru.u_blend.value = this._histOk ? 0.88 : 0.0;
    r.setRenderTarget(write);
    r.render(this.resolveScene, this.quadCam);
    this.compMat.uniforms.u_volTex.value = write.texture;
    this._hist = 1 - this._hist;
    this._histOk = true;
    this._prevViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    // Pass 3: Full-resolution atmospheric scattering + bilateral depth-aware upsampling + stars + shadows + tone mapping
    r.setRenderTarget(null);
    r.render(this.compScene, this.quadCam);
  }

  dispose() {
    this.sceneRT.depthTexture?.dispose();
    this.sceneRT.dispose();
    this.volRT.dispose();
    for (const h of this.histRT) h.dispose();
    this.resolveMat.dispose();
    this.blueNoise.dispose();
    this.volMat.dispose();
    this.compMat.dispose();
  }
}
