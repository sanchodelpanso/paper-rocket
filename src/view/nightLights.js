// Night lights. After the local sunset the towns light up, one building at a time, so the dusk line is ragged
// instead of a hard edge (after Sebastian Lague's Geographical Adventures: each light has its own switch-on time).
//   - Windows: kit window glass carries vertex alpha 0.5 (tools/toykit.py); propMaterial (toy.js) calls nightProp,
//     which makes that glass glow warm once the sun is low enough over the building. Each building, and each side of
//     it, has its own threshold, and some sides stay dark.
//   - City lights: every lit building is also a soft glowing point, faded in with distance. Up close the windows do
//     the work; from high up and from space the points draw the towns, where the buildings themselves are not drawn.
//   - Land glow: the ground around towns glows faintly orange (a low-resolution map of the lights, nightGround).
//   - Night rim: a dim violet rim on the ground at grazing angles, so coasts and hills still read at night.
// Everything follows the sun's height at its own place, so it is night over Arabia while it is afternoon at home.
// The look settings are uniforms in nightLook (land look panel, ?land, "Night" folder).
import * as THREE from 'three';
import { R, GEO_BASIS, geoOfDir } from '../sim/planet.js';

export const nightLook = {
  uNightOn: { value: -0.03 },          // sun height (sine) where the first lights come on: about 2° below the horizon
  uNightSpread: { value: 0.10 },       // the last ones come on this much later (about 6° more)
  uWinGlow: { value: 2.2 },            // lit window brightness
  uWinCol: { value: new THREE.Color('#ffc46e') },
  uWinLived: { value: 0.75 },          // share of building sides with someone home
  uCityGlow: { value: 1.0 },           // city light points: brightness
  uCitySize: { value: 1.0 },           // and size
  uCityCol: { value: new THREE.Color('#ffc977') },
  uLandGlow: { value: 0.15 },          // lamplight on the ground around towns
  uLandCol: { value: new THREE.Color('#ff9440') },
  uRim: { value: 0.1 },                // night rim light on the ground
  uRimCol: { value: new THREE.Color('#6a55c8') },
  uNightMap: { value: blankMap() },
  uGeoN: { value: new THREE.Matrix3().set(...GEO_BASIS) },
};
function blankMap() { const t = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat); t.needsUpdate = true; return t; }

// Shared GLSL: when the lights are on at a pixel, from the local sun height e and a 0..1 seed.
const SWITCH = /* glsl */ `
uniform float uNightOn, uNightSpread;
float nightOn(float e, float seed) { float th = uNightOn - seed * uNightSpread; return smoothstep(th + 0.012, th - 0.012, e); }
`;

// Window glass on kit buildings (propMaterial in toy.js calls this from onBeforeCompile).
export function nightProp(sh) {
  Object.assign(sh.uniforms, nightLook);
  const vdecl = 'varying float vWin; varying vec3 vWinSeed;';
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${vdecl}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      #if defined( USE_COLOR_ALPHA )
        vWin = 1.0 - step(0.2, abs(color.a - 0.5));     // alpha 0.5 = window glass
      #else
        vWin = 0.0;
      #endif
      {
        vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
        #endif
        // one seed per building (switch-on time) and one per side of it (lived in or not, warmth)
        vec3 side = floor(normal * 1.9 + 0.5);
        vec3 a = fract(ip * 0.01031 + vec3(0.13, 0.71, 0.37)); a += dot(a, a.yzx + 33.33);
        vec3 b = fract((ip + side * 17.3) * 0.01131 + vec3(0.61, 0.29, 0.83)); b += dot(b, b.yzx + 19.19);
        vWinSeed = vec3(fract((a.x + a.y) * a.z), fract((b.x + b.z) * b.y), fract((b.y + b.z) * b.x));
      }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${vdecl}
      uniform float uWinGlow, uWinLived; uniform vec3 uWinCol;
      ${SWITCH}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #if NUM_DIR_LIGHTS > 0
        if (vWin > 0.5) {
          float on = nightOn(planetSunElev(-vViewPosition, directionalLights[0].direction), vWinSeed.x) * step(vWinSeed.y, uWinLived);
          diffuseColor.rgb *= 1.0 - 0.6 * on;
          totalEmissiveRadiance += uWinCol * vec3(1.0, 0.9 + 0.2 * vWinSeed.z, 0.75 + 0.5 * vWinSeed.z) * uWinGlow * on;
        }
      #endif`);
}

// Glow around towns and the night rim on the ground (facetedGround in toy.js calls this; it has vGW, the world position).
export function nightGround(sh) {
  Object.assign(sh.uniforms, nightLook);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uNightMap; uniform mat3 uGeoN; uniform float uLandGlow, uRim; uniform vec3 uLandCol, uRimCol;
      ${SWITCH}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #if NUM_DIR_LIGHTS > 0
      {
        float eN = planetSunElev(-vViewPosition, directionalLights[0].direction);
        float night = nightOn(eN, 0.5), camAlt = length(cameraPosition) - ${R.toFixed(1)};
        if (night > 0.001) {
          vec3 g = normalize(uGeoN * vGW);
          vec2 uvN = vec2(atan(g.y, g.x) * 0.15915494 + 0.5, asin(clamp(g.z, -1.0, 1.0)) * 0.31830989 + 0.5);
          float glow = texture2D(uNightMap, uvN).r;
          // lamplight falling on the ground; stronger seen from far, where the towns are only a few pixels. Little of it among
          // mountains: their walls stand in its way, and it would turn a whole valley red
          totalEmissiveRadiance += diffuseColor.rgb * uLandCol * glow * uLandGlow * (1.0 - 0.88 * vRock.x) * night * (1.0 + 0.9 * smoothstep(800.0, 6000.0, length(vViewPosition)));
        }
        // violet rim at grazing angles, only in the dark and near the ground (from space the sky draws the air's rim)
        // (mountains take it from their smooth shape, or every small facet would get a glowing edge)
        float fres = pow(1.0 - clamp(dot(normalize(mix(normal, normalize(vNormal), vRock.x)), normalize(vViewPosition)), 0.0, 1.0), 3.0) * (1.0 - 0.55 * vRock.x);
        totalEmissiveRadiance += uRimCol * fres * uRim * (1.0 - smoothstep(-0.25, 0.02, eN)) * (1.0 - smoothstep(600.0, 2500.0, camAlt));
      }
      #endif`);
}

// Which decor kinds light up: anything with window glass, plus the older models by name.
const LIT_NAMES = /^(city_|house|church|farmhouse|lighthouse|station|market)/;
function hasGlass(geo) {
  if (geo.glass) return geo.glass();   // a packed model can tell (models.js)
  const c = geo.attributes.color;
  if (!c || c.itemSize < 4) return false;
  for (let i = 0; i < c.count; i++) if (Math.abs(c.getW(i) - 0.5) < 0.2) return true;
  return false;
}

// The city light points and the land-glow map, from the buildings decor.js placed.
export function buildNightLights(scene, decor) {
  const lit = {};
  for (const [name, k] of Object.entries(decor.kinds)) {
    if (!k?.geo) continue;
    if (!(hasGlass(k.geo) || LIT_NAMES.test(name))) continue;
    k.geo.boundingBox || k.geo.computeBoundingBox();
    lit[name] = k.geo.boundingBox.max.y;
  }
  const pos = [], seed = [], size = [], bright = [], spots = [];
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const own of decor.byTile.values()) for (const [name, list] of Object.entries(own)) {
    const top = lit[name]; if (top === undefined) continue;
    for (const o of list) {
      const hgt = top * o.scale.y, r = R + o.h + Math.min(hgt * 0.55, 30);
      pos.push(o.d.x * r, o.d.y * r, o.d.z * r);
      seed.push(rnd());
      size.push(7 + Math.min(hgt, 60) * 0.3);
      const w = Math.min(2.5, Math.max(0.6, hgt / 11));
      bright.push(w);
      spots.push([o.d, w]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  geo.setAttribute('aBright', new THREE.Float32BufferAttribute(bright, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...nightLook, uSun: { value: new THREE.Vector3(0, 1, 0) }, uPx: { value: 400 } },
    vertexShader: /* glsl */ `
      attribute float aSeed, aSize, aBright;
      uniform vec3 uSun; uniform float uPx, uCityGlow, uCitySize;
      varying float vI;
      ${SWITCH}
      void main() {
        vec3 up = normalize(position);
        float d = distance(cameraPosition, position);
        float on = nightOn(dot(up, uSun), aSeed);
        float near = smoothstep(380.0, 1100.0, d);                       // up close the lit windows take over
        float over = step(${(R * 0.995).toFixed(1)} / length(cameraPosition), dot(up, normalize(cameraPosition)) + 0.02);  // not past the horizon
        vI = on * near * over * aBright * uCityGlow;
        vec3 transformed = position + (cameraPosition - position) / d * min(d * 0.01, 40.0);   // a little toward the camera, clear of the ground
        #include <project_vertex>
        float px = aSize * uCitySize * uPx / max(-mvPosition.z, 1.0);
        vI *= min(1.0, px / 1.2);                                        // smaller than that: dimmer, not smaller
        gl_PointSize = vI > 0.002 ? clamp(px, 2.0, 14.0) : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCityCol;
      varying float vI;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float a = exp(-r2 * 5.0) * 0.8 + exp(-r2 * 40.0) * 0.9;           // soft halo with a bright core
        gl_FragColor = vec4(uCityCol * vI * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    // Pure light added on top. Alpha is left alone: the sky composite (skySpace.js) reads the scene's alpha as
    // "something drawn here", and would hide the sky behind every point.
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; points.renderOrder = 2;
  scene.add(points);
  nightLook.uNightMap.value = landGlowMap(spots);

  return {
    points, count: seed.length,
    update(camera, sunDir, renderer) {
      mat.uniforms.uSun.value.copy(sunDir).normalize();
      const h = renderer.getDrawingBufferSize(_v2).y;
      mat.uniforms.uPx.value = 0.5 * h * camera.projectionMatrix.elements[5];
    },
  };
}
const _v2 = new THREE.Vector2();

// A 2048×1024 latitude/longitude map of how much town light reaches the ground: a tight core and a wide halo
// around every lit building (~18 m per pixel at the equator; 2 MB).
function landGlowMap(spots) {
  const W = 2048, H = 1024, acc = new Float32Array(W * H), mpp = Math.PI * R / H;
  const core = 16 / mpp, halo = 34 / mpp, reach = Math.ceil(halo * 3);
  const G = 24, glow = Float32Array.from({ length: reach * reach * G + 2 }, (_, i) => Math.exp(-i / G / (2 * core * core)) + 0.14 * Math.exp(-i / G / (2 * halo * halo)));   // the light at a squared distance of i / G pixels
  const cells = new Map();   // houses on the same pixel count as one light, in their middle
  for (const [d, w] of spots) {
    const [lat, lon] = geoOfDir(d.x, d.y, d.z), x = (lon / 360 + 0.5) * W, y = (lat / 180 + 0.5) * H, k = Math.floor(y) * W + Math.floor(x), c = cells.get(k);
    if (c) { c[0] += w; c[1] += w * x; c[2] += w * y; } else cells.set(k, [w, w * x, w * y]);
  }
  for (const [w, wx, wy] of cells.values()) {
    const cx = wx / w, cy = wy / w, sx = Math.max(0.05, Math.cos((cy / H - 0.5) * Math.PI));
    const rx = Math.min(W / 4, Math.ceil(reach / sx));
    for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(H - 1, Math.ceil(cy + reach)); y++) {
      const dy = y + 0.5 - cy;
      for (let i = Math.floor(cx - rx); i <= Math.ceil(cx + rx); i++) {
        const dx = (i + 0.5 - cx) * sx, r2 = dx * dx + dy * dy;
        if (r2 > reach * reach) continue;
        acc[y * W + ((i % W) + W) % W] += w * glow[(r2 * G + 0.5) | 0];
      }
    }
  }
  const data = new Uint8Array(W * H);
  for (let i = 0; i < data.length; i++) data[i] = Math.round(255 * (1 - Math.exp(-acc[i] * 0.16)));
  const t = new THREE.DataTexture(data, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
