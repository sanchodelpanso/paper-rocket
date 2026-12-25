// Toy kit: bright colours, shared materials and builders for smooth, rounded toy-like shapes.
// Shading comes from soft lights plus baked darkening low down on each object (cheap fake ambient occlusion).
import * as THREE from 'three';
import { mountainLook, mountainTextures, MOUNTAIN_PARS, MOUNTAIN_PAINT, MOUNTAIN_LIGHT, hazeLook, HAZE_GLSL, ICE_PARS } from './mountains.js';
import { tuftLook, TUFT_GLSL } from './tufts.js';
import { farUniforms, FAR_GLSL } from './farShadow.js';
import { reachLook, REACH_GLSL, GRAIN_GLSL } from './reach.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nightGround, nightProp } from './nightLights.js';
import { inlandGround } from './inlandWater.js';
import { fieldsGround } from './fields.js';
import { seaLook } from './sea.js';
import { SHORE_GLSL } from './shoreGround.js';
import { asiaGlsl } from './asiaGround.js';
import { placeGlsl, PLACE_CLASSIC, placeUniforms } from './placeGround.js';
import { rng } from '../sim/dice.js';
import { COL, LOOK, R, WATER, TRAIL, trailWaves, heroPaths } from '../sim/planet.js';

export const INK = {
  grass: '#8cc63f', grassDark: '#6eae2e', forest: '#4f9f33', pine: '#457d4c',
  cream: '#fff6e6', red: '#e2412f', redDark: '#b5301f', wood: '#c8925a', trunk: '#8a5a36',
  leaf: '#6a9e45', leafDark: '#4c7c33', bush: '#7dab4e', gold: '#f2b632', grey: '#9aa1a8',
  ink: '#33323a', white: '#ffffff', sea: '#2f9be0', sand: '#f2dca0', snow: '#f4f8fb', rock: '#a3a9b5',
};

export { rng };   // seeded random (sim/dice.js)

function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Fine grass speckle: near-white with soft darker flecks, multiplied over the ground colours. Tiles seamlessly.
export function grassTexture() {
  return canvasTex(256, (g, S) => {
    const r = rng(7);
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 5200; i++) {
      const x = r() * S, y = r() * S, l = 1.5 + r() * 3.5, v = 200 + r() * 55;
      g.strokeStyle = `rgba(${v},${v},${v},0.55)`; g.lineWidth = 1;
      for (const [dx, dy] of [[0, 0], [S, 0], [0, S], [-S, 0], [0, -S]]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + (r() - 0.5) * 1.5, y + dy - l); g.stroke(); }
    }
    for (let i = 0; i < 900; i++) { const v = 255; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(r() * S, r() * S, 1, 1); }
  });
}

export const mats = {};
// The ground: low-poly facets. Flat shading lights each triangle on its own; each facet also takes most of its
// colour from one corner (a flat varying) and a small random tint, so the land reads as a patchwork of facets.
// The grass detail map is laid on at half strength.
// The ground's look, live-tunable (see landPanel.js, opened with ?land). Soft low-poly, like
// docs/reference/art-target-meadow-coast.webp: smooth colour, gentle facets from the light that fade with distance,
// broad tonal patches in the meadows, and no per-triangle checkerboard.
export const groundLook = {
  uFacet: { value: 0.2 },        // flat land: 0 smooth shading … 1 every triangle lit flat
  uFacetSteep: { value: 0.5 },   // mountains and cliffs: how much each (small, ~12 m) facet shows
  uFacetFar: { value: 900 },     // facets fade out by this distance (m)
  uFacetCol: { value: 0.0 },     // 0 smooth colour … 1 each triangle takes one corner's colour
  uFacetColSteep: { value: 0.55 }, // the same on steep rock and snow: crisp facets, snow patches with sharp edges
  uJitter: { value: 0.015 },     // random brightness per triangle (±)
  uJitterSteep: { value: 0.03 }, // the same on steep ground
  uRockShade: { value: 0.5 },    // extra light and shade on steep facets by how they face the sun (mountain look)
  uRockBump: { value: 0.12 },    // fine rocky bumps on steep ground (shader detail, no extra triangles; strong = blotchy)
  uTex: { value: 0.22 },         // grass detail texture strength
  uPatch: { value: 0.2 },        // painted patches in green land: how much lighter and darker (±)
  uPatchSize: { value: 130 },    // the size of the big ones (m); smaller ones lie on them
  uRelief: { value: 1.0 },       // hills and hollows of green land, stronger in the light than they are
  uGrove: { value: 0.42 },       // soft dark ground under trees and beside houses (farShadow.js)
  uWarm: { value: 0.35 },        // light patches lean yellow-green
  uSat: { value: 0.95 },         // saturation
  uGain: { value: 1.22 },         // brightness
  uSandEdge: { value: 0.9 },     // how far the beach's upper edge wanders (m of height), with grass tufts on the sand
  // The beach sand and its height follow the land palette and LOOK.sand (planet.js, the look panel); wet sand at the
  // waterline is the sea's own (sea.js), so the sea's wavy edge and the ground meet in one colour.
  uSand: { get value() { return _sand.setRGB(COL.beach[0], COL.beach[1], COL.beach[2], THREE.SRGBColorSpace); } },
  uSandH: { get value() { return LOOK.sand; } },
  uWetSand: seaLook.uWetSand,
};
const _sand = new THREE.Color();
const TW = trailWaves(), glWaves = W => W.map(([a, b, c, p, k]) => `{ float q = dot(d, vec3(${a.toFixed(4)}, ${b.toFixed(4)}, ${c.toFixed(4)})) + ${p.toFixed(4)}; f += ${k.toFixed(4)} * sin(q); g += ${k.toFixed(4)} * cos(q) * vec3(${a.toFixed(4)}, ${b.toFixed(4)}, ${c.toFixed(4)}); }`).join('\n');
// Metres from the middle of the nearest footpath (trailDist in planet.js, same waves).
const HP = heroPaths(), HPN = HP.lines.reduce((n, l) => n + l.length, 0);
const TRAIL_GLSL = `
  const vec3 HPATH[${HPN}] = vec3[${HPN}](${HP.lines.flat().map(p => `vec3(${p.map(v => v.toFixed(2)).join(',')})`).join(',')});
  float gTrail(vec3 up) {
    vec3 hp = up * ${R.toFixed(1)} - vec3(${HP.mid.map(v => v.toFixed(3)).join(',')});
    if (dot(hp, hp) < ${(HP.reach ** 2).toFixed(1)}) {   // the composed valley has its own two paths
      float m = 1e9;
      for (int i = 0; i < ${HPN - 1}; i++) {
        if (i == ${HP.lines[0].length - 1}) continue;
        vec3 a = HPATH[i], b = HPATH[i + 1] - a, q = hp - a; q -= b * clamp(dot(q, b) / dot(b, b), 0.0, 1.0); m = min(m, dot(q, q));
      }
      return sqrt(m);
    }
    vec3 d = up, g = vec3(0.0); float f = 0.0;
    ${glWaves(TW.warp)}
    float o = f * ${TW.warpK.toFixed(6)};
    d = up + vec3(o, -0.6 * o, 0.8 * o); f = 0.0; g = vec3(0.0);
    ${glWaves(TW.ridges)}
    g -= up * dot(g, up);
    return abs(f - ${TRAIL.toFixed(3)}) / (length(g) / ${R.toFixed(1)} + 1e-4);
  }`;
const GNOISE = /* glsl */`
  float gHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  // Painted patches: the random number of the nearest of eight jittered points, with a soft border between pieces.
  float gPatch(vec3 p, float crisp) {
    vec3 b = floor(p - 0.5); float w = 1e-6, v = 0.0;
    for (int i = 0; i < 8; i++) {
      vec3 q = b + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1); float h = gHash(q); vec3 e = q + 0.5 + (vec3(h, fract(h * 37.7), fract(h * 91.3)) - 0.5) * 0.85 - p;
      float k = exp(-dot(e, e) * crisp); v += k * fract(h * 57.3); w += k;
    }
    return v / w;
  }
  float gNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(gHash(i), gHash(i + vec3(1, 0, 0)), f.x), mix(gHash(i + vec3(0, 1, 0)), gHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(gHash(i + vec3(0, 0, 1)), gHash(i + vec3(1, 0, 1)), f.x), mix(gHash(i + vec3(0, 1, 1)), gHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;
function facetedGround(map) {
  const painted = mountainTextures();
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, groundLook, mountainLook, tuftLook, painted, farUniforms, placeUniforms);
    const decl = '#include <common>\nflat varying vec3 vFlatCol; flat varying float vFacet; varying vec3 vGW; varying vec4 vRock; varying vec4 vRelief; flat varying vec3 vFlatAt;';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `${decl}\nattribute vec4 rockLook; attribute vec4 relief;`).replace('#include <color_vertex>', `#include <color_vertex>
      vFlatCol = color.rgb; vRock = rockLook; vRelief = relief; vFlatAt = position;   // one corner of the triangle
      vGW = (modelMatrix * vec4(position, 1.0)).xyz;
      { vec3 p3 = fract(position * 0.1031); p3 += dot(p3, p3.zyx + 31.32); vFacet = fract((p3.x + p3.y) * p3.z); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `${decl}
        uniform float uFacet, uFacetSteep, uFacetFar, uFacetCol, uFacetColSteep, uJitter, uJitterSteep, uRockShade, uRockBump, uTex, uPatch, uPatchSize, uRelief, uGrove, uWarm, uSat, uGain, uSandEdge, uSandH;
        uniform vec3 uSand, uWetSand;
        ${MOUNTAIN_PARS}${GNOISE}${placeGlsl('gHash', 'gNoise')}${asiaGlsl('gNoise')}${ICE_PARS}${SHORE_GLSL}${TUFT_GLSL}${TRAIL_GLSL}${FAR_GLSL}`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${HAZE_GLSL(R)}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * vec3(0.44, 0.52, 0.68) * planetSkyLevel(-vViewPosition), 0.85 * gPchalk);   // chalk in the shade (placeGround.js)\n${MOUNTAIN_LIGHT}`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        diffuseColor.rgb *= mix(vec3(1.0), texture2D(map, vMapUv).rgb, uTex);
      #endif`)
      .replace('#include <color_fragment>', `
        {
          // Steep ground that is not green (rock, snow, cliffs) takes crisp per-triangle colour; meadows stay smooth.
          vec3 up0 = normalize((viewMatrix * vec4(normalize(vGW), 0.0)).xyz);
          float st0 = smoothstep(0.04, 0.25, 1.0 - dot(normalize(vNormal), up0));
          st0 *= 1.0 - 0.8 * smoothstep(0.03, 0.15, vColor.g - max(vColor.r, vColor.b));
          float white = min(vColor.r, min(vColor.g, vColor.b)), ragged = (gNoise(vGW * 0.075) * 0.55 + gNoise(vGW * 0.26 + 9.0) * 0.45 - 0.5) * 0.7 * smoothstep(0.4, 0.52, white) * (1.0 - smoothstep(0.64, 0.74, white));
          float snowy = smoothstep(0.58, 0.63, white + ragged);   // snow and ice: a ragged edge, also on flat ground
          float fc = mix(uFacetCol, uFacetColSteep, max(st0, snowy)), jt = mix(uJitter, uJitterSteep, st0);
          vec3 c = diffuseColor.rgb * mix(vColor.rgb, vFlatCol, fc) * (1.0 - jt + 2.0 * jt * vFacet);
          { float t = clamp((white - 0.32) / 0.6, 0.0, 0.86); vec3 bareC = max((c - t * 0.93) / (1.0 - t), c * 0.3); c = mix(mix(c, bareC, smoothstep(0.08, 0.2, t)), mix(c, vec3(0.92, 0.94, 0.95), 0.85 * (1.0 - smoothstep(0.68, 0.76, white))), snowy); gIce = snowy;
            c *= mix(vec3(1.0), vec3(0.74, 0.83, 0.92), snowy * smoothstep(0.42, 0.66, gNoise(vGW * 0.021 + 4.0) * 0.6 + gNoise(vGW * 0.075 + 8.0) * 0.4)); }   // blue hollows in wide snow; beside the snow the land keeps its own colour instead of fading to white
          ${MOUNTAIN_PAINT(R)}${PLACE_CLASSIC}
          {   // Beach, painted per pixel from the height: its upper edge wanders and grass creeps onto it in tufts;
              // darker wet sand at the waterline. None on snow and ice.
            float hF = length(vGW) - ${R.toFixed(1)}, fwS = length(fwidth(vGW)), nearS = 1.0 - smoothstep(1.5, 6.0, fwS);
            float bn = gNoise(vGW * 0.11) * 0.6 + gNoise(vGW * 0.37 + 3.0) * 0.4;
            float tf = gNoise(vGW * 1.4 + 7.0); vec3 shoreG = normalize(uGeoF * vGW), shoreK = shoreKind(shoreG); shoreK.x = mix(clamp(vRock.y, 0.0, 1.0), shoreK.x, shoreK.z);
            float edge = hF - (${WATER.toFixed(2)} + uSandH * (1.0 - 0.48 * mix(smoothstep(0.66, 0.78, shoreG.z), shoreK.x, shoreK.z))) + ((bn - 0.5) * uSandEdge + (tf - 0.5) * 0.4) * nearS;
            float sandF = (1.0 - smoothstep(-0.05, 0.05, edge)) * (1.0 - snowy) * smoothstep(-80.0, -40.0, vRock.z) * (1.0 - placeBare());
            sandF *= 1.0 - smoothstep(0.74, 0.8, tf) * smoothstep(-0.45, -0.1, edge) * nearS;   // tufts on the upper sand
            float wetF = 1.0 - smoothstep(0.1, 0.32, hF - ${WATER.toFixed(2)} - 0.12 + (bn - 0.5) * 0.18 * nearS);
            vec3 sc = mix(uSand * (0.95 + 0.1 * gNoise(vGW * 0.5 + 1.0) * nearS), uWetSand, wetF);
            sc = shoreSand(sc, shoreK, vec3(0.66, 0.66, 0.65), 0.85);   // grey shingle in the cold south and north, black sand in Iceland (sea.js too)
            c = mix(c, sc, sandF);
          }
          // Broad patches of tone in green land, faded out where they would shimmer (seen from far up).
          float green = smoothstep(0.015, 0.09, c.g - max(c.r, c.b));
          float fw = length(fwidth(vGW));
          float pk = green * (1.0 - smoothstep(uPatchSize * 0.04, uPatchSize * 0.25, fw));
          if (pk > 0.0) {
            vec3 pp = vGW + (gNoise(vGW * 0.05) - 0.5) * 16.0;
            float pn = (gPatch(pp / uPatchSize + 5.0, 16.0) - 0.5) * 1.1 + (gPatch(pp / (uPatchSize * 0.33), 14.0) - 0.5) * 0.8 + (gNoise(vGW / (uPatchSize * 2.4)) - 0.5) * 0.7;
            c *= 1.0 + uPatch * pn * 1.6 * pk;
            c = mix(c, c * vec3(1.16, 1.04, 0.86), uWarm * smoothstep(0.05, 0.6, pn) * pk);      // light pieces lean to straw,
            c = mix(c, c * vec3(0.8, 0.95, 0.9), uWarm * smoothstep(0.05, 0.6, -pn) * pk);       // dark ones to a cooler green
            float tg = green * (1.0 - smoothstep(0.05, 0.12, st0)) * uTuftGreen;
            if (tg > 0.02 && fw < 1.6) {   // tufts of grass, in loose drifts
              vec4 tf = gTufts(-vViewPosition, up0, vMapUv * 9.0, 0.15 + 0.8 * smoothstep(0.35, 0.65, gNoise(vGW * 0.035 + 31.0) * 0.65 + gNoise(vGW * 0.12) * 0.35));
              c *= 1.0 - 0.13 * tf.z * tg; c = mix(c, c * mix(vec3(0.84, 0.92, 0.76), mix(vec3(1.4, 1.27, 0.85), vec3(1.18, 1.3, 0.95), tf.w), tf.y), tf.x * tg);
            }
          }
          c.r = mix(c.r, max(c.r, c.g * 0.36), 0.85 * green);   // no neon greens: some warmth in every one
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = max(mix(vec3(l), c, mix(uSat, 1.0, vRock.x)), 0.0) * uGain;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {   // facets: blend in the triangle's own normal. Gentle on flat land and fading with distance; crisp on
            // steep ground (mountains, cliffs), where they stay visible much further away.
          vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          vec3 upV = normalize((viewMatrix * vec4(normalize(vGW), 0.0)).xyz);
          float steep = smoothstep(0.04, 0.25, 1.0 - dot(normal, upV)), dist = length(vViewPosition);
          float kFlat = uFacet * (1.0 - smoothstep(uFacetFar * 0.3, uFacetFar, dist));
          float kSteep = uFacetSteep * (1.0 - smoothstep(uFacetFar * 1.5, uFacetFar * 5.0, dist));
          kSteep = mix(kSteep, 0.92, vRock.x * smoothstep(0.03, 0.1, 1.0 - dot(fn, upV)));
          float wide = (1.0 - smoothstep(-80.0, -40.0, vRock.z)) * gSnowW * (1.0 - smoothstep(0.05, 0.16, 1.0 - dot(fn, upV)));   // the great ice of the poles: big planes of its own (iceFacet) instead of the mesh's small triangles
          normal = normalize(mix(normal, fn, max(mix(kFlat, kSteep, steep), vRock.x * max(gRockW, gSnowW) * 0.92) * (1.0 - wide)));
          normal = normalize(normal + (normal - upV) * 0.9 * gIce * (1.0 - wide));   // ice fields are nearly flat: lean their facets apart, as in the art target
          if (wide > 0.0) { vec3 ig = iceFacet(vGW) * wide * (1.0 - smoothstep(9.0, 30.0, length(fwidth(vGW)))); normal = normalize(normal - (viewMatrix * vec4(ig, 0.0)).xyz); }
          normal = normalize(normal + (normal - upV) * uRelief * (1.0 - vRock.x) * smoothstep(0.015, 0.09, vColor.g - max(vColor.r, vColor.b)));
          // Mountain facets each lean a little their own way in the light, so neighbours on one wall differ (mountains.js).
          vec3 rv = vec3(fract(vFacet * 17.31), fract(vFacet * 31.73), fract(vFacet * 47.17)) - 0.5;
          normal = normalize(normal + (viewMatrix * vec4((rv * uFacetTilt * vRock.x * max(0.22, max(gRockW, gSnowW * 0.55)) + gTilt) * (1.0 - wide), 0.0)).xyz);
          normal = normalize(normal + (normal - upV) * uGrassRelief * vRock.x * (1.0 - max(gRockW, gSnowW)));   // the valley floor's lumps show in the light
          // Rock texture: two octaves of small bumps (~7 m and ~2.5 m), from the slope of a noise in world space.
          // Only on steep ground that is not green, faded out where a pixel is bigger than the bumps.
          float bk = uRockBump * steep * (1.0 - vRock.x) * (1.0 - smoothstep(0.03, 0.15, vColor.g - max(vColor.r, vColor.b)));
          float fwb = length(fwidth(vGW));
          bk *= 1.0 - smoothstep(1.5, 5.0, fwb);
          if (bk > 0.001) {
            vec3 q = vGW / 7.0, e = vec3(0.35, 0.0, 0.0);
            vec3 gb = vec3(gNoise(q + e.xyy) - gNoise(q - e.xyy), gNoise(q + e.yxy) - gNoise(q - e.yxy), gNoise(q + e.yyx) - gNoise(q - e.yyx));
            vec3 q2 = vGW / 2.5 + 11.0;
            gb += 0.5 * vec3(gNoise(q2 + e.xyy) - gNoise(q2 - e.xyy), gNoise(q2 + e.yxy) - gNoise(q2 - e.yxy), gNoise(q2 + e.yyx) - gNoise(q2 - e.yyx));
            vec3 gv = (viewMatrix * vec4(gb, 0.0)).xyz;
            normal = normalize(normal - bk * 1.6 * (gv - normal * dot(gv, normal)));
          }
          #if NUM_DIR_LIGHTS > 0
            // Mountains: steep facets turned to the sun get brighter, those turned away darker, as in the art target
            // (the sky light alone leaves them flat). Only by day, and fading out with the facets.
            vec3 sunV = directionalLights[0].direction;
            float day = smoothstep(-0.05, 0.2, dot(upV, sunV)), ds = dot(fn, sunV);
            float rk = uRockShade * steep * (1.0 - smoothstep(uFacetFar * 1.5, uFacetFar * 5.0, dist)) * day;
            float shade = max(1.0 + rk * (ds - 0.4), 0.5);
            diffuseColor.rgb *= mix(shade, 1.0, max(vRock.x, gPchalk));
          #endif
        }`);
    fieldsGround(sh);  // farm fields and forest canopy (fields.js)
    nightGround(sh);   // town glow and the night rim (nightLights.js)
    inlandGround(sh);  // lakes and rivers (inlandWater.js; added last, so it runs before the night glow)
  };
  return m;
}
// World props from the Blender toy kit (tools/toykit.py): smooth Lambert that keeps the model's own normals (crisp
// faces, rounded bevels, fluffy canopies). The vertex colour's alpha is a tint mask: the per-instance colour reaches
// only the painted parts (walls, foliage), so roofs, windows and trims keep their colours.
export const propLook = {
  uLift: { value: 0.55 },    // own colour added as light, so shaded walls stay pastel (follows the local sky: off at night);
                             // 1.3 washed out the sun: lit and shaded walls looked the same
  uSat: { value: 0.96 },
  uLeafy: { value: 0 },      // 1: greens turn from teal to warm leaf green, and lighter
  uDry: { value: 0 },        // 1: stands in the Andes' dry valleys, lit like the rock there (mountains.js) and not by green meadows
};
// Faceted plants (jungle trees, ferns, grass, boulders) get less of their own colour as light, so the facets turned to
// the sun and away from it stay apart, as in the art targets.
export const facetLook = { uLeafy: { value: 0.55 }, uLift: { value: 0.16 }, uSat: { value: 0.92 }, uDry: { value: 0 } };
export const leafLook = { uLeafy: { value: 1 }, uLift: { value: 0.16 }, uSat: { value: 0.88 }, uDry: { value: 0 } };   // the round and pointed trees: more light and shade than houses
export const dryLook = { uLeafy: { value: 0 }, uLift: { value: 0.05 }, uSat: { value: 1.0 }, uDry: { value: 1 } };
function propMaterial(look = propLook) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, look, farUniforms, hazeLook, reachLook);
    // The land's long shadows (farShadow.js), looked up at each corner: soft, and cheap on thousands of props.
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying float vFarLit; varying vec2 vGrain;\n${FAR_GLSL}${REACH_GLSL}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vGrain = vec2(0.0, 1.0);
      #if defined( USE_INSTANCING ) && defined( USE_INSTANCING_COLOR )   // how far off it is drawn, and how tall it stands there (reach.js)
        { vec3 at = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz, t = instanceColor.rgb, m = metresOf(t); vGrain = grainsOf(at, m); transformed *= vGrain.x < 1.0 && vGrain.y > 0.0 ? grown(at, m.x) : 0.0; }
      #endif
      { vec4 pw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          pw = instanceMatrix * pw;
        #endif
        pw = modelMatrix * pw; vFarLit = farShade(pw.xyz, normalize(pw.xyz)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${HAZE_GLSL(R)}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= vFarLit;
        #if NUM_HEMI_LIGHTS > 0
          if (uDry > 0.0) {
            float w = 0.5 * dot(normal, planetUpView(-vViewPosition)) + 0.5; vec3 sk = hemisphereLights[0].skyColor;
            reflectedLight.indirectDiffuse *= (vec3(dot(sk, vec3(0.3, 0.55, 0.15))) * vec3(1.22, 1.28, 1.4) * (0.2 + 0.8 * w) + sk * vec3(0.36, 0.26, 0.15) * (1.0 - w)) / max(mix(hemisphereLights[0].groundColor, sk, w), vec3(1e-3));
            reflectedLight.directDiffuse *= 1.12;
          }
          float hz = hazeAt(-vViewPosition) * 0.8;
          reflectedLight.directDiffuse *= 1.0 - hz; totalEmissiveRadiance *= 1.0 - hz; reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, hazeCol(-vViewPosition), hz);
        #endif`)
      .replace('#include <common>', `#include <common>\nuniform float uLift, uSat, uDry, uLeafy; varying float vFarLit; varying vec2 vGrain;\n${GRAIN_GLSL}`)
      .replace('void main() {', 'void main() {\n  grain(vGrain);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float g = diffuseColor.g, lf = uLeafy * smoothstep(0.0, 0.3, (g - max(diffuseColor.r, diffuseColor.b)) / max(g, 1e-3));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(max(diffuseColor.r, g * 0.5), g, min(diffuseColor.b, g * 0.34)) * 1.45, lf);
          float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = max(mix(vec3(l), diffuseColor.rgb, uSat), 0.0);
          // walls get more than roofs: the sun lights vertical faces poorly at noon, the reference keeps them bright
          float vert = 1.0 - abs(dot(normal, planetUpView(-vViewPosition)));
          totalEmissiveRadiance += diffuseColor.rgb * uLift * mix(0.45, 1.0, vert) * planetSkyLevel(-vViewPosition);   // dims at night
        }`);
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      #if defined( USE_COLOR_ALPHA )
        #ifdef USE_INSTANCING_COLOR
          vec3 tint = instanceColor.rgb; metresOf(tint); vColor.rgb = color.rgb * mix(vec3(1.0), tint, step(0.75, color.a));   // a 0.5 = window glass: no tint
        #endif
        vColor.a = 1.0;
      #endif`);
    nightProp(sh);     // window glass lights up after sunset (nightLights.js)
  };
  m.customProgramCacheKey = () => 'prop';
  return m;
}

export function initMaterials() {
  mats.grassTex = grassTexture();
  mats.ground = facetedGround(mats.grassTex);
  mats.toy = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });
  mats.toyFlat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, flatShading: true });
  mats.prop = propMaterial();
  mats.propFacet = propMaterial(facetLook);
  mats.propDry = propMaterial(dryLook);
  mats.propLeaf = propMaterial(leafLook);
  mats.glossy = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0 });
  mats.cloud = new THREE.MeshLambertMaterial({ color: '#8c8c8c', vertexColors: true, emissive: '#dce7f4', emissiveIntensity: 1 });   // mostly self-lit: white tops, soft blue-grey bellies
  return mats;
}

// Set one colour on every vertex; keep only position, normal, uv and colour so geometries merge.
const KEEP = ['position', 'normal', 'uv', 'color'];
export function paint(geo, color, flat = false) {
  let g = geo;
  if (flat && g.index) g = g.toNonIndexed();
  if (!g.attributes.normal || flat) g.computeVertexNormals();
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
  return g;
}
// Merge anything: indexed or not.
export const merge = list => mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)));
// Flat-shaded part (crisp toy blocks).
export const prep = (geo, color) => paint(geo, color, true);

// Darken colours toward the bottom of a shape: y0 → dark, y1 → full colour.
export function shadeBottom(geo, y0, y1, dark = 0.6) {
  const p = geo.attributes.position, c = geo.attributes.color;
  for (let i = 0; i < p.count; i++) {
    let t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0))); t = t * t * (3 - 2 * t);
    const k = dark + (1 - dark) * t;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return geo;
}

// A flat outline extruded with softly rounded edges, centred on z=0.
export function slab(shapeOrPts, depth, color, bevel = 0.06) {
  const shape = shapeOrPts instanceof THREE.Shape ? shapeOrPts : new THREE.Shape(shapeOrPts);
  const b = Math.min(bevel, depth * 0.3);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - 2 * b), bevelEnabled: b > 0.001, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -depth / 2 + b);
  return paint(g, color, true);
}

// A lumpy ball made of several spheres: canopies, bushes, clouds, sheep.
export function puffBall(r, parts, rand, { detail = 1, squashY = 0.85, spread = 0.55, flatBottom = null } = {}) {
  const list = [];
  for (let i = 0; i < parts; i++) {
    const a = rand() * Math.PI * 2, rr = i === 0 ? 0 : r * spread * (0.6 + rand() * 0.4), s = i === 0 ? r : r * (0.55 + rand() * 0.3);
    const g = new THREE.IcosahedronGeometry(s, detail).scale(1, squashY, 1).translate(Math.cos(a) * rr, (rand() - 0.3) * r * 0.35, Math.sin(a) * rr);
    if (flatBottom != null) { const p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) < flatBottom) p.setY(k, flatBottom + (p.getY(k) - flatBottom) * 0.15); }
    list.push(g);
  }
  return mergeGeometries(list);
}

// Soft round glow sprite (sun, stars).
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, inner); gr.addColorStop(0.25, inner.replace(/[\d.]+\)$/, '0.85)')); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
