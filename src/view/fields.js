// Farm fields and forest canopy, painted in the ground shader (toy.js calls fieldsGround from facetedGround's
// onBeforeCompile). Each ground vertex carries `land` = (farm, forest) from landUse() in planet.js (terrain.js).
// Farms: blocks of ~230 m, each turned its own way and cut into strips of fields: yellow wheat, ripe gold, green
// crops, ploughed earth and hay, with furrows up close and dark hedges between fields. Forests: a soft, blobby
// canopy of light crowns and dark hollows up close (smooth noise, no cell edges), broad clumps of light and shade from
// higher up. Both fade to their average colour where a pixel gets too big for
// the pattern, so nothing shimmers from space.
import * as THREE from 'three';
import { GEO_BASIS, R } from '../sim/planet.js';
import { CROP_GLSL } from './cropGround.js';
import { asiaGlsl } from './asiaGround.js';

const col = hex => ({ value: new THREE.Color(hex) });
export const fieldLook = {
  uFields: { value: 1 },          // farm patchwork strength (0 = plain meadow and wheat blobs as before)
  uFieldSize: { value: 44 },      // typical field length (m)
  uHedge: { value: 0.55 },        // hedge darkness between fields
  uFurrow: { value: 0.07 },       // furrow stripes in the fields, up close
  uCanopy: { value: 1 },          // forest crowns and clumps
  uCrownTilt: { value: 0.5 },     // soft bumps of the canopy (light and shadow sides)
  uCanopyDark: col('#1f5e2a'), uCanopyLit: col('#6cae3c'),
  uCrop0: col('#ecc94f'), uCrop1: col('#dca63a'), uCrop2: col('#8fc64a'),   // wheat, ripe wheat, young crop
  uCrop3: col('#64a83e'), uCrop4: col('#b98a57'), uCrop5: col('#cfdc78'),   // deep green, ploughed, hay
  uHedgeCol: col('#3f7a34'),
  uGeoF: { value: new THREE.Matrix3().set(...GEO_BASIS) },
};

export function fieldsGround(sh) {
  Object.assign(sh.uniforms, fieldLook);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 land; varying vec2 vLand;')
    .replace('#include <color_vertex>', '#include <color_vertex>\n      vLand = land;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vLand;
      uniform float uFields, uFieldSize, uHedge, uFurrow, uCanopy, uCrownTilt; uniform mat3 uGeoF; uniform vec3 uCanopyDark, uCanopyLit;
      uniform vec3 uCrop0, uCrop1, uCrop2, uCrop3, uCrop4, uCrop5, uHedgeCol;
      float fHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }${CROP_GLSL}`)
    .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
      vec3 crownTilt = vec3(0.0);   // world-space tilt of the normal over a crown (applied after the normal is set up)
      {
        float farm = vLand.x * uFields, forest = vLand.y * uCanopy;
        if (farm < 0.5 && diffuseColor.r > diffuseColor.b * 1.6) {   // dunes
          vec2 at = degAt(normalize(uGeoF * vGW)); if (at.y > -17.5 && at.y < 107.0) { float du = sandSea(at); if (du > 0.01) diffuseColor.rgb = dunePaint(diffuseColor.rgb, du, vGW, vMapUv * 9.0, 0.0, 0.7 * length(fwidth(vGW)), leeOf(normalize(uGeoF * vGW), normalize(uGeoF * (vec4(normalize(vNormal), 0.0) * viewMatrix).xyz))); }
        }
        if (farm > 0.01 || forest > 0.01) {
          vec3 g = normalize(uGeoF * vGW);
          float lat = asin(clamp(g.z, -1.0, 1.0)), lon = atan(g.y, g.x);
          vec2 p = vec2(lon * cos(lat), lat) * ${R.toFixed(1)};   // metres east and north
          float px = 0.7 * length(fwidth(vGW));                    // metres per pixel
          if (farm > 0.01) {
            vec2 bc = floor(p / 230.0);
            float a = (fHash(bc) - 0.5) * 1.3, ca = cos(a), sa = sin(a);
            vec2 q = vec2(ca * p.x + sa * p.y, -sa * p.x + ca * p.y);
            float fw = uFieldSize * (0.7 + 0.6 * fHash(bc + 3.1)), fh = fw * (0.35 + 0.45 * fHash(bc + 7.3));
            float row = floor(q.y / fh);
            q.x += fHash(vec2(row, bc.x + bc.y * 57.0)) * fw;      // fields in each strip start at their own place
            vec2 cell = vec2(floor(q.x / fw), row), f = fract(q / vec2(fw, fh));
            float k = fHash(cell + bc * 31.7);
            vec3 crop = k < 0.28 ? uCrop0 : k < 0.40 ? uCrop1 : k < 0.60 ? uCrop2 : k < 0.73 ? uCrop3 : k < 0.86 ? uCrop4 : uCrop5;
            crop *= 0.92 + 0.16 * fHash(cell + 9.1);
            float near = 1.0 - smoothstep(0.4, 1.6, px);
            crop *= 1.0 + uFurrow * near * sin(q.y * 6.2832 / 2.4);           // furrows
            float own = fieldCrop(g, fHash(cell + bc * 17.3 + 5.5)); if (own > 0.5) crop = cropPaint(own, q, k, near, 1.0 - smoothstep(1.2, 3.5, px));   // the fields a country is known for (cropGround.js)
            float detail = own > 0.5 ? 1.0 - smoothstep(2.5, 7.0, px) : 1.0 - smoothstep(fh * 0.12, fh * 0.4, px);       // too small to draw: the average colour
            vec3 avg = (uCrop0 + uCrop1 + uCrop2 * 1.2 + uCrop3 + uCrop4 * 0.8 + uCrop5) / 6.0;
            crop = mix(avg, crop, detail);
            // Hedges along the field edges (thinner than a pixel from far: fade out).
            vec2 bf = fract(p / 230.0) * 230.0;
            float e = min(min(f.x, 1.0 - f.x) * fw, min(f.y, 1.0 - f.y) * fh);
            e = min(e, min(min(bf.x, 230.0 - bf.x), min(bf.y, 230.0 - bf.y)));
            float hw = 0.9 + 0.5 * fHash(cell + 4.4);
            float hedge = (1.0 - smoothstep(hw - 0.5 * px, hw + 0.5 * px, e)) * (1.0 - smoothstep(1.5, 5.0, px)) * uHedge;
            crop = mix(crop, uHedgeCol, hedge);
            float wild = step(0.93, fHash(cell + 2.2));                    // a few fields left as meadow
            diffuseColor.rgb = mix(diffuseColor.rgb, crop, farm * (1.0 - wild * detail));
            if (lon > 1.38) { float st = stepsAt(vec2(lat, lon) * 57.29578); if (st > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, stepsPaint(length(vGW) - ${R.toFixed(1)}, vGW), farm * smoothstep(0.1, 0.5, st) * smoothstep(0.004, 0.02, 1.0 - dot(normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz), normalize(vGW)))); }   // rice on the hillsides (asiaGround.js)
          }
          if (forest > 0.01) {
            // Up close: soft crowns (~7 m blobs with ~3 m lumps) over darker hollows, smooth noise with no edges.
            float cnear = 1.0 - smoothstep(0.8, 3.0, px), cmid = 1.0 - smoothstep(10.0, 40.0, px);
            vec3 q1 = vGW / 7.0, q2 = vGW / 2.8 + 5.0;
            float canopy = smoothstep(0.2, 0.8, gNoise(q1) * 0.7 + gNoise(q2) * 0.3);
            float clump = gNoise(vGW / 38.0) * 0.6 + gNoise(vGW / 13.0 + 3.0) * 0.4;
            // Colour: the canopy up close, broad clumps from higher up, the plain forest green from far.
            float dw = deepWoods(g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.115, 0.066), dw * forest);
            vec3 fc = mix(diffuseColor.rgb, mix(mix(uCanopyDark, uCanopyLit, canopy), mix(vec3(0.018, 0.070, 0.045), vec3(0.090, 0.200, 0.095), canopy), dw) * (0.9 + 0.2 * clump), 0.55 * cnear);
            fc *= mix(1.0, 0.82 + 0.36 * clump, cmid * (1.0 - cnear * 0.5));
            diffuseColor.rgb = mix(diffuseColor.rgb, fc, forest);
            // Soft bumps from the slope of the big blobs, so the sun lights one side of each.
            if (cnear > 0.0) {
              vec3 e = vec3(0.3, 0.0, 0.0), upW = normalize(vGW);
              vec3 gb = vec3(gNoise(q1 + e.xyy) - gNoise(q1 - e.xyy), gNoise(q1 + e.yxy) - gNoise(q1 - e.yxy), gNoise(q1 + e.yyx) - gNoise(q1 - e.yyx));
              crownTilt = -(gb - upW * dot(gb, upW)) * uCrownTilt * cnear * forest;
            }
          }
        }
      }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (dot(crownTilt, crownTilt) > 0.0) normal = normalize(normal + (viewMatrix * vec4(crownTilt, 0.0)).xyz);`);
}
