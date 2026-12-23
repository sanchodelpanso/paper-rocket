// Lakes and rivers, painted in the ground shader (toy.js calls inlandGround from facetedGround's onBeforeCompile).
// The water's shape comes from the maps built by sim/inland.js (signed metres to the water's edge, one map per continent,
// in one texture here), so it is crisp at any distance and on any ground grid; planet.js has already carved a flat bed under it
// and banks beside it. Colours follow the sea's (sea.js): pale at the edge, turquoise, then blue where it is wide.
import * as THREE from 'three';
import { GEO_BASIS, R, WATER, dirOfGeo } from '../sim/planet.js';
import { meshHeightCache } from '../sim/tiles.js';
import { REGIONS } from '../sim/inland.js';
import { seaTime, seaHooks } from './sea.js';

const col = hex => ({ value: new THREE.Color(hex) });
// The maps lie on shelves in one texture no wider than any graphics chip can take (4096), the tallest first.
const PLACE = new Map(), [AW, AH] = (() => {
  let x = 0, y = 0, tall = 0, wide = 0; for (const G of [...REGIONS].sort((a, b) => b.H - a.H)) { if (x + G.W > 4096) { y += tall + 2; x = tall = 0; } PLACE.set(G, [x, y]); x += G.W + 2; tall = Math.max(tall, G.H); wide = Math.max(wide, x - 2); }
  return [wide, y + tall];
})();
// Metres to the water's edge at a latitude and longitude (radians), negative in the water, thousands where there is none near.
export const INLAND_GLSL = /* glsl */`
  uniform sampler2D uInlandMap; uniform vec4 uInlandBox[${REGIONS.length}], uInlandAt[${REGIONS.length}];
  float inlandLL(float lat, float lon) {
    float d = 1e4;
    for (int i = 0; i < ${REGIONS.length}; i++) {
      vec4 b = uInlandBox[i], a = uInlandAt[i]; vec2 uv = vec2((lon - b.z) / (b.w - b.z), (b.y - lat) / (b.y - b.x));
      if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) { float q = (textureLod(uInlandMap, a.xy + uv * a.zw, 0.0).r * 255.0 - 128.0) / 1.5; if (q < 84.0) d = min(d, q); }
    }
    return d;
  }`;
export const inlandLook = {
  uWShore: col('#9be4d4'), uWShallow: col('#4abdbb'), uWMid: col('#4597be'), uWDeep: col('#3a78a6'),
  uWFoam: col('#f4fbff'), uWBank: col('#e9d6a0'), uWSilt: col('#a9d8bf'),
  uWGlint: { value: 0.8 },     // sun sparkle on the water
  uWRim: { value: 0.6 },       // white rim at the water's edge (seen from near)
  uInlandMap: { value: blank() },
  uInlandBox: { value: REGIONS.map(G => new THREE.Vector4(G.lat0, G.lat1, G.lon0, G.lon1).multiplyScalar(Math.PI / 180)) },
  uInlandAt: { value: REGIONS.map(G => new THREE.Vector4(PLACE.get(G)[0] / AW, PLACE.get(G)[1] / AH, G.W / AW, G.H / AH)) },   // where each map lies in the texture
  uGeoW: { value: new THREE.Matrix3().set(...GEO_BASIS) },
  uWT: seaTime,
};
function blank() { const t = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat); t.needsUpdate = true; return t; }

// Hand the shader the map once sim/inland.js has built it.
export function setInlandMap(inland) {
  if (!inland.ready) return;
  const all = new Uint8Array(AW * AH).fill(255);
  for (const [G, [x, y]] of PLACE) for (let r = 0; r < G.H; r++) all.set(G.dist.subarray(r * G.W, (r + 1) * G.W), (y + r) * AW + x);
  openMouths(inland, all);
  const t = new THREE.DataTexture(all, AW, AH, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
  inlandLook.uInlandMap.value = t;
}

// Where a river meets the sea its banks swing out like the end of a trumpet and run into the beach, instead of meeting it in a sharp
// corner. Only the painted map is changed (the ground keeps its shape), and it is fitted to the ground as it is drawn: `up` is how far a
// place lies from the drawn waterline, about 20 m for each metre of height. At the waterline the river's edge has moved out by `turn`
// metres, along a quarter of a circle, so it comes in level with the shore; both sea shaders let sand and foam taper off toward it.
function openMouths(inland, all) {
  const MPD = R * Math.PI / 180, height = meshHeightCache(), fade = x => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  for (const M of inland.mouths) {
    const G = M.box, [px, py] = PLACE.get(G), at = py * AW + px, cl = Math.cos(M.lat * Math.PI / 180), base = Math.max(9, Math.min(20, 0.5 * M.w)), r0 = M.w / 2 + base + 20, reach = r0 + 30, half = 0.7 * M.w;
    const row0 = Math.max(0, Math.floor((G.lat1 - M.lat - reach / MPD) / G.dlat)), row1 = Math.min(G.H - 1, Math.ceil((G.lat1 - M.lat + reach / MPD) / G.dlat));
    const col0 = Math.max(0, Math.floor((M.lon - reach / (MPD * cl) - G.lon0) / G.dlon)), col1 = Math.min(G.W - 1, Math.ceil((M.lon + reach / (MPD * cl) - G.lon0) / G.dlon));
    for (let r = row0; r <= row1; r++) for (let c = col0; c <= col1; c++) {
      const b = G.dist[r * G.W + c]; if (b === 255) continue;
      const lat = G.lat1 - (r + 0.5) * G.dlat, lon = G.lon0 + (c + 0.5) * G.dlon, y = (lat - M.lat) * MPD, x = (lon - M.lon) * MPD * cl, k = 1 - fade((Math.hypot(x, y) - r0) / 30);
      if (k <= 0) continue;
      const d = (b - 128) / 1.5, turn = base * (1 + 0.3 * Math.sin(x * 0.045 + M.lon * 40) * Math.cos(y * 0.045 + M.lat * 40));   // no two banks alike
      const up = Math.max(0, Math.min(turn, 20 * (height(...dirOfGeo(lat, lon)) - WATER - 0.12))), move = k * (turn - Math.sqrt(turn * turn - (turn - up) ** 2));
      const to = d >= move ? d - move : d - move * Math.max(0, d + half) / (move + half);   // the channel gets wider, not deeper
      all[r * AW + at + c] = Math.max(0, Math.min(254, Math.round(128 + 1.5 * to)));
    }
  }
}

// River mouths in the sea shader (sea.js): no surf rolling into a mouth and no foam line across it (the beach's sand and foam taper off
// toward the river's edge), and the river's
// water carries on into the sea, its colours (the same ramp as below) fading into the sea's over ~4 m of depth. The
// sea's waves and sparkles settle in that plume, and the river's ripples settle as it comes down to the sea (below),
// so the two meet calm and alike at the waterline. Around the mouth, a pale silty fan with ragged edges spreads into
// the sea, with sandbars in it (wet sand ringed by lacy foam), like the bars inside the estuary (inland.js).
seaHooks.push(sh => {
  for (const k of ['uInlandMap', 'uInlandBox', 'uInlandAt', 'uWShore', 'uWShallow', 'uWMid', 'uWDeep', 'uWSilt']) sh.uniforms[k] = inlandLook[k];
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
      ${INLAND_GLSL}
      uniform vec3 uWShore, uWShallow, uWMid, uWDeep, uWSilt;`)
    .replace('float foam = clamp(', `float riverPlume = 0.0;
        {   // river mouths (inlandWater.js)
          vec3 gi = normalize(uGeo * vW);
          float dIn = inlandLL(asin(clamp(gi.z, -1.0, 1.0)), atan(gi.y, gi.x));
          if (dIn < 84.0) {
            float px = 0.7 * fw;
            dIn -= clamp(px * 0.6 - 3.0, 0.0, 20.0);
            float mouth = 1.0 - smoothstep(-1.0, 10.0, dIn);
            float dw = max(-dIn, 0.0) * 0.35;   // at the sea the river is a shallow estuary: pale, like the coast
            vec3 rc = mix(uWShore, uWShallow, smoothstep(0.0, 3.5, dw));
            rc = mix(rc, uWMid, smoothstep(4.0, 14.0, dw));
            rc = mix(rc, uWDeep, smoothstep(16.0, 45.0, dw));
            rc = mix(rc, uWMid, 0.8 * smoothstep(3.0, 12.0, px));
            riverPlume = mouth * (1.0 - smoothstep(0.0, 4.0, d));
            // The fan: silty pale water spreading out from the mouth, its edge torn by noise.
            float fan = (1.0 - smoothstep(-2.0, 22.0 + 26.0 * sNoise(vW * 0.03 + 3.0), dIn)) * (1.0 - smoothstep(1.0, 5.0, d));
            water = mix(water, mix(rc, uWSilt, 0.3 + 0.15 * (1.0 - riverPlume)), max(riverPlume, fan * 0.7));   // 0.3: as the river paints it
            // Sandbars out in the fan (not in the channel itself), with lace around them.
            float bn = 0.65 * sNoise(vW * 0.075 + 11.0) + 0.35 * sNoise(vW * 0.19 + 2.0);
            float barZone = fan * smoothstep(2.0, 8.0, dIn) * detail;
            float bz = bn - (1.0 - barZone) * 0.3;   // the zone shrinks the bars, their edges stay crisp
            float bar = smoothstep(0.6, 0.62, bz);
            float ring = (smoothstep(0.54, 0.6, bz) - bar) * (0.5 + 0.5 * lace + 0.3 * smoothstep(0.6, 0.95, l1));
            // The beach's wavy edge and its foam grow narrow toward the river's edge and end there, where the bank comes in.
            float side = smoothstep(0.0, 18.0, dIn), dry = smoothstep(-0.5 - 0.5 * px, 0.5 + 0.5 * px, dIn), ds = d - edgeN * side, thin = band * mix(0.2, 1.0, side);
            sandy = (1.0 - smoothstep(-0.02, 0.03, ds)) * step(-1.5, d) * dry;
            shore = max((1.0 - smoothstep(thin * 0.45, thin, ds + wob * 0.1 * side)) * (0.8 + 0.2 * sNoise(vW * 0.3)), lace * uLace * (1.0 - smoothstep(0.12, 0.55 + 0.45 * sNoise(vW * 0.06 + 4.0), ds)) * side);
            shore *= (1.0 - sandy) * smoothstep(-2.0, 0.5, dIn);
            sandy = max(sandy, bar);
            sandCol = mix(sandCol, min(uWetSand * 1.28, vec3(1.0)), bar * smoothstep(0.63, 0.68, bz));   // dry sand on top of the bars
            crest *= 1.0 - max(mouth, fan * 0.8);
            shore = max(shore * (1.0 - bar), ring * 0.9);
          }
        }
        float foam = clamp(`)
    .replace('float calm = open * (1.0 - foam) * detail * (1.0 - sandy);', 'float calm = open * (1.0 - foam) * detail * (1.0 - sandy) * (1.0 - 0.85 * riverPlume);   // the plume is as calm as the river')
    // ... and mirrors the sky as the river does (inlandGround below), or the waterline between them shows as a straight step in tone.
    .replace('fres * uMirror * open * (1.0 - sandy));', `fres * uMirror * open * (1.0 - sandy) * (1.0 - riverPlume));
          outgoingLight += vec3(0.34, 0.52, 0.66) * 0.3 * pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 4.0) * riverPlume * (1.0 - sandy) * planetSkyLevel(-vViewPosition);`);
});

export function inlandGround(sh) {
  Object.assign(sh.uniforms, inlandLook);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${INLAND_GLSL}
      uniform mat3 uGeoW; uniform float uWGlint, uWRim, uWT;
      uniform vec3 uWShore, uWShallow, uWMid, uWDeep, uWFoam, uWBank, uWSilt;`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {   // lakes and rivers (inlandWater.js)
        vec3 g = normalize(uGeoW * vGW);
        float d = inlandLL(asin(clamp(g.z, -1.0, 1.0)), atan(g.y, g.x));      // metres to the water's edge, negative in it
        if (d < 84.0) {
          float px = 0.7 * length(fwidth(vGW));                                 // metres per pixel here
          float dd = d - clamp(px * 0.6 - 3.0, 0.0, 20.0);                      // thin rivers stay a pixel or two wide from far
          if (dd < px + 3.0) {
            float calmR = smoothstep(0.15, 1.2, length(vGW) - ${R.toFixed(1)} - (${WATER.toFixed(2)}));   // 0 where a river reaches the sea
            float wet = 1.0 - smoothstep(-0.5 * px, 0.5 * px, dd), depth = -d * mix(0.35, 1.0, calmR), near = 1.0 - smoothstep(2.0, 6.0, px);
            vec3 wc = mix(uWShore, uWShallow, smoothstep(0.0, 3.5, depth));
            wc = mix(wc, uWMid, smoothstep(4.0, 14.0, depth));
            wc = mix(wc, uWDeep, smoothstep(16.0, 45.0, depth));
            wc = mix(wc, uWMid, 0.8 * smoothstep(3.0, 12.0, px));                  // from far, thin rivers read blue, not pale
            wc *= 0.95 + 0.1 * gNoise(vGW * 0.05 + vec3(0.0, uWT * 0.02, 0.0));   // soft painterly patches
            wc = mix(wc, uWSilt, 0.3 * (1.0 - calmR));                              // silty where it meets the sea
            wc = mix(wc, uWFoam, uWRim * near * (1.0 - smoothstep(0.15, 0.8, depth)));   // white rim at the edge
            float bank = smoothstep(-0.2, 0.3, dd) * (1.0 - smoothstep(0.6, 1.8, dd)) * 0.55 * near;   // a thin pale bank
            diffuseColor.rgb = mix(mix(diffuseColor.rgb, uWBank, bank), wc, wet); gWet = wet;
            if (wet > 0.0) {
              // The water lies flat (the bank may tilt the triangle), with small ripples that catch the sun.
              vec3 upW = normalize(vGW), q = vGW * 0.7 + vec3(uWT * 0.25, 0.0, -uWT * 0.2), e = vec3(0.4, 0.0, 0.0);
              vec3 rg = vec3(gNoise(q + e.xyy) - gNoise(q - e.xyy), gNoise(q + e.yxy) - gNoise(q - e.yxy), gNoise(q + e.yyx) - gNoise(q - e.yyx)) * calmR * (1.0 - smoothstep(0.12, 0.7, px));   // gone before they shimmer
              rg -= upW * dot(rg, upW);
              vec3 nW = normalize((viewMatrix * vec4(upW - rg * 0.26, 0.0)).xyz);
              normal = normalize(mix(normal, nW, wet));
              vec3 V = normalize(vViewPosition);
              float fres = pow(1.0 - clamp(dot(nW, V), 0.0, 1.0), 4.0);
              totalEmissiveRadiance += vec3(0.34, 0.52, 0.66) * 0.3 * fres * wet * planetSkyLevel(-vViewPosition);   // sky reflection
              #if NUM_DIR_LIGHTS > 0
                vec3 Hh = normalize(directionalLights[0].direction + V);
                float glint = pow(max(dot(nW, Hh), 0.0), 90.0) * (1.0 - smoothstep(0.4, 1.4, px)) * calmR;   // only up close: from far up rivers would flash white, and calm water at a mouth turns to a pale wash
                totalEmissiveRadiance += directionalLights[0].color * planetSunColor(planetSunElev(-vViewPosition, directionalLights[0].direction)) * glint * uWGlint * wet;
              #endif
            }
          }
        }
      }`);
}
