// What grows on the painted land: grass, tussocks, reeds, undergrowth, stones and shrubs everywhere, and the crops standing on the fields (wheat, corn,
// sunflowers, vines, beans, lavender, tea, rice…). Only the painted look has it; nothing in the game knows about it.
//
// The ground itself says what grows where. A map of the land round the camera is kept in pieces ("pages", 74 m wide): the ground's own shader paints each
// page once, seen from straight above (coverMaterial in ground.js): its colour, its height, which plant stands there, how tall, and the way to the next row of
// the field. So every plant has the colour of the ground it stands on, wheat stands where wheat is painted, and nothing grows on paths, water, rock or snow.
// Roads, the runway and the footprints of buildings are stamped out of the page afterwards.
//
// The plants are placed by the graphics chip: every layer below is a grid that hangs on the land (nothing slides along with the camera), drawn with one call for
// all pages in sight. A blade is at least a few pixels wide, so far grass turns into brush dabs by itself; at the end of its reach a layer shrinks into the ground.
// Dials: cover in palette.js. Pages are made a few in each picture, the nearest first; the map is told apart by tile, so it follows terrain.js.
import * as THREE from 'three';
import { R, M1, biome, heightDir, dirOf, dirOfGeo, sOfDir, wOfDir } from '../sim/planet.js';
import { T, faceDir } from '../sim/tiles.js';
import { LAUNCH } from '../sim/launchSite.js';
import { garageMatrix } from '../garage/place.js';
import { rng } from '../view/toy.js';
import { PAINT, INFO_OUT, paintUniforms } from './glsl.js';
import { coverMaterial } from './ground.js';
import { cover, land } from './palette.js';

const FACE = Math.PI / 2 * R, PER = 16, PAGE = FACE / (T * PER), PX = 96, GRID = 13, SLOTS = GRID * GRID, FAR = 400;   // a face's edge and a page (m), dots along a page, pages along the map, how far plants are drawn (m)
const F1 = v => v.toFixed(4);

// ---- Shaders
const PLACE = /* glsl */`
  attribute vec4 aSpot, aPage;   // where this piece of the grid begins on the face (m), the page's slot, the face · where the page begins, the height its own heights count from, how far it has grown in
  uniform sampler2D uAtA; uniform highp sampler2D uAtB; uniform mat3 uFaces[6]; uniform vec4 uGrid;   // cell (m), cells along a piece, reach (m), layer
  uniform float uDense, uWind;
  const float PAGE = ${F1(PAGE)}, PX = ${PX}.0;
  vec4 hash4(vec3 p) { vec4 q = fract(p.xyzx * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
  vec3 onFace(vec2 q) { vec2 t = tan((q * ${(2 / FACE).toExponential(9)} - 1.0) * 0.78539816339); return normalize(uFaces[int(aSpot.w + 0.5)] * vec3(t, 1.0)); }
  ivec2 slotAt() { int s = int(aSpot.z + 0.5); return ivec2(s % ${GRID}, s / ${GRID}) * ${PX}; }
  void look(vec2 q, out vec4 A, out vec4 B) { ivec2 at = slotAt() + ivec2(clamp((q - aPage.xy) / PAGE * PX, 0.0, PX - 1.0)); A = texelFetch(uAtA, at, 0); B = texelFetch(uAtB, at, 0); A.rgb *= A.rgb; A.a = floor(A.a * 255.0 + 0.5); }
  float heightAt(vec2 q) { return aPage.z + textureLod(uAtB, (vec2(slotAt()) + clamp((q - aPage.xy) / PAGE * PX, 0.5, PX - 0.5)) / ${F1(PX * GRID)}, 0.0).r; }
  // Gusts: broad waves of wind that run over grass and corn alike. 0 calm … 1.
  float gust(vec2 q) { float a = aNoise2(q / 31.0 - vec2(uTime * 0.21, uTime * 0.09)), b = aNoise2(q / 11.0 - vec2(uTime * 0.42, uTime * 0.13) + 9.0); return smoothstep(0.42, 0.86, a * 0.66 + b * 0.42); }
  void away() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`;
const LIT_VARS = 'varying vec3 vLit, vDim, vUpV; varying float vSunAt;';
// The light on a plant standing at root: vLit in the sun, vDim in the shade, vSunAt how much of the sun gets there (hills, trees, clouds; the plane's shadow comes in the fragment).
const LIGHTEN = /* glsl */`
  void lighten(vec3 c, vec3 root, vec3 w, vec3 n, vec3 up, float thin) {
    float e = dot(up, uSun), dist = distance(w, uCam), h = length(w) - RP; vec3 key, shade; dayLight(e, key, shade);
    float back = pow(max(dot(normalize(w - uCam), uSun), 0.0), 4.0) * thin;                                     // against the light the tips glow
    float face = smoothstep(-0.10, 0.22, mix(e, dot(n, uSun), 0.7));
    vSunAt = farShade(root, up) * cloudSun(root, 0.5);
    vLit = inAir(c * (key * mix(0.80, 1.05, face) + key * back * vec3(0.27, 0.36, 0.13)), w, dist, h); vDim = inAir(c * shade, w, dist, h); vUpV = (viewMatrix * vec4(n, 0.0)).xyz;
  }`;
const TAIL = /* glsl */`
    #include <project_vertex>
    vec3 transformedNormal = (viewMatrix * vec4(up, 0.0)).xyz; vec4 worldPosition = vec4(transformed, 1.0);
    #include <shadowmap_vertex>
  }`;
const HEAD = `
  #define LAMBERT
  #include <common>
  #include <shadowmap_pars_vertex>
  ${PAINT}
  ${PLACE}
  ${LIT_VARS}
  ${LIGHTEN}`;
const FRAG_PARS = `${INFO_OUT}
  #define LAMBERT
  uniform vec3 diffuse; uniform float opacity;
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <lights_pars_begin>
  #include <normal_pars_fragment>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  ${LIT_VARS}`;
const FRAG = /* glsl */`${FRAG_PARS}
  void main() { gl_FragColor = vec4(mix(vDim, vLit, vSunAt * getShadowMask()), 1.0); gInfo = vec4(normalize(vUpV).xy * 0.5 + 0.5, 0.0, 1.0); }`;

// Blades: kinds that are nothing but stalks. For each kind: height, width, share of the blades that grow, how much they stand in tufts · tone at the foot · tone at the tip · how far they bow, how heavy the head is, from which distance on.
const BLADE = /* glsl */`
  attribute vec3 aBlade;   // side −1 … 1, along 0 … 1, which blade
  void kindOf(float k, out vec4 S, out vec3 lo, out vec3 hi, out vec3 M) {
    S = vec4(0.0); lo = vec3(0.70, 0.74, 0.72); hi = vec3(1.09, 1.13, 0.90); M = vec3(0.38, 0.0, 0.0);
    if (k < 0.5) return;
    if (k < 1.5) S = vec4(0.46, 0.075, 0.90, 0.75);                                                                                     // meadow
    else if (k < 2.5) { S = vec4(0.92, 0.075, 0.66, 0.96); lo = vec3(0.50, 0.46, 0.38); hi = vec3(1.10, 1.08, 0.92); M = vec3(0.62, 0.0, 0.0); }      // dry grass, in tussocks
    else if (k < 3.5) { S = vec4(1.05, 0.085, 1.0, 0.0); lo = vec3(0.60, 0.47, 0.34); hi = vec3(1.10, 1.05, 0.94); M = vec3(0.20, 1.0, 0.0); }        // wheat
    else if (k < 4.5) { S = vec4(2.05, 0.22, 0.95, 0.0); lo = vec3(0.48, 0.58, 0.55); hi = vec3(1.22, 1.14, 0.80); M = vec3(0.34, 0.25, 50.0); }      // corn, seen from farther off
    else if (k < 5.5) { S = vec4(1.45, 0.20, 0.85, 0.0); lo = vec3(0.22, 0.34, 0.20); hi = vec3(1.12, 1.02, 0.80); M = vec3(0.12, 1.6, 58.0); }       // sunflowers, the same
    else if (k < 6.5) { S = vec4(0.55, 0.20, 0.9, 0.0); lo = vec3(0.55, 0.64, 0.60); hi = vec3(1.20, 1.18, 0.95); M = vec3(0.5, 0.5, 0.0); }          // beans
    else if (k < 7.5) { S = vec4(1.35, 0.24, 0.9, 0.0); lo = vec3(0.42, 0.52, 0.45); hi = vec3(1.18, 1.14, 0.88); M = vec3(0.3, 0.7, 0.0); }          // vines
    else if (k < 8.5) { S = vec4(0.62, 0.10, 1.0, 0.0); lo = vec3(0.46, 0.55, 0.42); hi = vec3(1.18, 1.10, 1.22); M = vec3(0.4, 0.8, 0.0); }          // lavender
    else if (k < 9.5) { S = vec4(0.45, 0.14, 1.0, 0.0); lo = vec3(0.24, 0.42, 0.20); hi = vec3(1.16, 1.10, 1.10); M = vec3(0.1, 1.5, 0.0); }          // tulips
    else if (k < 10.5) { S = vec4(0.95, 0.12, 1.0, 0.0); lo = vec3(0.40, 0.55, 0.30); hi = vec3(1.10, 1.10, 1.0); M = vec3(0.25, 1.2, 0.0); }         // rapeseed
    else if (k < 11.5) { S = vec4(0.55, 0.07, 0.95, 0.2); lo = vec3(0.62, 0.74, 0.60); hi = vec3(1.16, 1.16, 0.94); M = vec3(0.35, 0.0, 0.0); }       // rice
    else if (k < 12.5) { S = vec4(0.80, 0.24, 1.0, 0.0); lo = vec3(0.45, 0.55, 0.48); hi = vec3(1.22, 1.18, 0.92); M = vec3(0.2, 0.9, 0.0); }         // tea
    else if (k < 13.5) { S = vec4(0.22, 0.07, 0.8, 0.0); lo = vec3(0.78, 0.74, 0.62); hi = vec3(1.12, 1.08, 0.95); M = vec3(0.3, 0.0, 0.0); }         // stubble, mown hay
    else if (k < 14.5) { S = vec4(1.55, 0.085, 0.75, 0.85); lo = vec3(0.50, 0.58, 0.50); hi = vec3(1.18, 1.08, 0.76); M = vec3(0.30, 0.35, 0.0); }    // reeds
    else if (k < 16.5) { S = vec4(0.72, 0.15, 0.75, 0.9); lo = vec3(0.55, 0.62, 0.62); hi = vec3(1.45, 1.36, 1.0); M = vec3(0.8, 0.0, 0.0); }         // undergrowth of the woods, fronds
    else if (k < 17.5) { S = vec4(0.34, 0.09, 0.8, 0.95); lo = vec3(0.62, 0.60, 0.58); hi = vec3(1.18, 1.10, 0.96); M = vec3(0.65, 0.0, 0.0); }       // heath and tundra, low cushions
  }
  void main() {
    int id = gl_InstanceID % int(uGrid.y * uGrid.y); vec2 cell = vec2(id % int(uGrid.y), id / int(uGrid.y)), g = mod(floor(aSpot.xy / uGrid.x + 0.5) + cell, 1024.0);
    vec4 tuft = hash4(vec3(g, 3.1 + uGrid.w)), r1 = hash4(vec3(g, aBlade.z * 7.0 + 11.0 + uGrid.w)), r2 = hash4(vec3(g.yx + 5.0, aBlade.z * 3.0 + 40.0 + uGrid.w));
    vec2 loose = aSpot.xy + (cell + r1.xy) * uGrid.x, q = loose, out2 = vec2(0.0); vec4 A, B, S; vec3 lo, hi, M; look(loose, A, B); kindOf(A.a, S, lo, hi, M);
    if (S.w > 0.0 && r2.w < S.w) {   // it belongs to a tuft: the blades of a cell stand together and lean apart
      vec2 mid = aSpot.xy + (cell + 0.2 + 0.6 * tuft.xy) * uGrid.x, off = (r1.xy - 0.5); out2 = off * 2.0; q = mid + off * min(uGrid.x * 0.62, 0.9); vec4 A2; look(q, A2, B); if (A2.a != A.a) { A = A2; kindOf(A.a, S, lo, hi, M); }
    }
    if (S.w == 0.0 && dot(B.ba, B.ba) > 0.0) { q += B.ba * 0.93; vec4 A2; look(q, A2, B); if (A2.a == A.a) A.rgb = A2.rgb; }   // onto its row
    if (S.x <= 0.0 || r2.z > S.z * uDense * min(B.g + 0.35, 1.0)) { away(); return; }
    if (A.a > 10.5 && A.a < 11.5 && A.b > A.r) A.rgb = vec3(0.235, 0.480, 0.105);   // seedlings in a flooded paddy
    vec3 up = onFace(q), root = up * (RP + heightAt(q) - 0.05); float d = distance(root, uCam), y = aBlade.y, y2 = y * y;
    float grow = (1.0 - smoothstep(uGrid.z * 0.62, uGrid.z, d)) * aPage.w * smoothstep(0.5, 2.2, d) * (M.z > 0.0 ? smoothstep(M.z * 0.75, M.z * 1.25, d) : 1.0); if (grow < 0.02) { away(); return; }
    float H = S.x * B.g * (0.68 + 0.64 * r2.x) * (S.w > 0.0 ? 0.8 + 0.5 * tuft.z : 1.0) * grow, W = S.y * (0.75 + 0.5 * r1.z) + d * 0.00125 * (1.0 + S.y * 3.0);
    vec3 V = normalize(uCam - root), side = cross(up, V); side /= max(length(side), 0.05); vec3 flat1 = cross(side, up); float top = clamp(dot(V, up), 0.0, 1.0);
    side = normalize(side + flat1 * (r1.w - 0.5) * 0.9);
    vec3 ax = normalize(onFace(q + vec2(1.0, 0.0)) - up), ay = cross(up, ax); if (dot(ay, onFace(q + vec2(0.0, 1.0)) - up) < 0.0) ay = -ay;
    float gu = gust(q), sway = (gu * 0.75 + 0.10 * sin(uTime * 2.7 + r1.x * 6.3 + q.x)) * uWind; vec2 bow = (out2 * 0.9 + (r2.xy - 0.5) * 0.8) * M.x + vec2(0.80, 0.34) * sway * (M.x + 0.12);
    // Seen from above, blades lie back a little, so they still show as strokes.
    vec3 p = root + up * H * (y - 0.22 * y2 * dot(bow, bow)) + (ax * bow.x + ay * bow.y) * H * y2 - flat1 * H * y * 0.62 * smoothstep(0.25, 0.85, top);
    float wide = M.y > 0.0 ? mix(mix(0.42, 1.0, smoothstep(0.2, 0.7, y)) * (1.0 - 0.75 * smoothstep(0.8, 1.0, y)), mix(0.5, 1.35 * smoothstep(0.35, 0.72, y) + 0.3, 0.8) * (1.0 - 0.45 * smoothstep(0.85, 1.0, y)), clamp(M.y - 0.8, 0.0, 1.0)) : mix(0.9, 1.0, smoothstep(0.0, 0.4, y)) * (1.0 - 0.95 * smoothstep(0.35, 1.0, y));
    p += side * aBlade.x * W * wide * 0.5 * min(grow * 2.0, 1.0);
    float calm = 1.0 - 0.60 * smoothstep(50.0, 300.0, d), t = r1.w * 0.6 + tuft.w * 0.4;                                                 // far off the blades keep closer to the ground's own tone
    vec3 c = A.rgb * mix(lo, hi, smoothstep(0.05, 0.85, y)); c *= 1.0 + calm * (0.30 * smoothstep(0.66, 0.74, t) - 0.22 * smoothstep(0.34, 0.26, t)) + 0.13 * gu * y;
    if (A.a > 13.5 && A.a < 14.5) c = mix(c, vec3(0.36, 0.27, 0.12), 0.55 * smoothstep(0.7, 0.95, y) * step(0.5, r2.y));                         // cat's-tails
    vec3 n = normalize(up + side * aBlade.x * 0.35 + flat1 * 0.25); lighten(c, root, p, n, up, y2 * 0.9);
    vec3 transformed = p;
${TAIL}`;

// Plants with a shape of their own, one to a cell: corn, sunflowers. Colour: rgb × the field's when a = 1, itself when a = 0.
const PLANT = /* glsl */`
  attribute vec4 aTone; uniform float uKind;
  void main() {
    int id = gl_InstanceID % int(uGrid.y * uGrid.y); vec2 cell = vec2(id % int(uGrid.y), id / int(uGrid.y)), g = mod(floor(aSpot.xy / uGrid.x + 0.5) + cell, 1024.0);
    vec4 r1 = hash4(vec3(g, 91.0 + uKind)), A, B; vec2 q = aSpot.xy + (cell + 0.25 + 0.5 * r1.xy) * uGrid.x; look(q, A, B);
    if (A.a != uKind) { away(); return; } vec2 row = B.ba; q += row * 0.97;
    vec3 up = onFace(q), root = up * (RP + heightAt(q) - 0.06); float d = distance(root, uCam), grow = (1.0 - smoothstep(uGrid.z * 0.72, uGrid.z, d)) * aPage.w * smoothstep(0.8, 3.0, d); if (grow < 0.02) { away(); return; }
    vec3 ax = normalize(onFace(q + vec2(1.0, 0.0)) - up), ay = cross(up, ax); float a = r1.z * 6.2832, s = (0.82 + 0.36 * r1.w) * grow, gu = gust(q);
    if (uKind == 5.0) { vec3 to = uSun - up * dot(uSun, up); a = atan(dot(to, ay), dot(to, ax)) - 1.5708 + (r1.z - 0.5) * 0.9; }                 // sunflowers look toward the sun
    float ca = cos(a), sa = sin(a); vec3 X = ax * ca + ay * sa, Z = ay * ca - ax * sa, P = position * s; P.xz *= 0.85 + 0.3 * r1.x;
    vec3 n = normalize(X * normal.x + up * normal.y + Z * normal.z), bend = (ax * 0.92 + ay * 0.39) * (gu * 0.16 + 0.02 * sin(uTime * 2.3 + r1.x * 6.3)) * uWind * P.y * P.y * 0.55;
    vec3 p = root + X * P.x + up * P.y + Z * P.z + bend, V = normalize(uCam - p); if (dot(n, V) < 0.0) n = -n;
    vec3 c = mix(aTone.rgb, A.rgb * aTone.rgb, aTone.a) * (0.88 + 0.26 * r1.w); lighten(c, root, p, normalize(n + up * 0.35), up, 0.8 * aTone.a);
    vec3 transformed = p;
${TAIL}`;

// Stones and shrubs on wild land, and the bushes of vineyards, bean fields and tea gardens.
const WILD = /* glsl */`
  float chance(float k, bool stone) {   // how many cells of the grid carry one
    if (stone) return k < 0.5 ? 0.0 : k < 1.5 ? 0.07 : k < 2.5 ? 0.24 : k < 13.5 ? 0.0 : k < 14.5 ? 0.16 : k < 16.5 ? 0.05 : k < 17.5 ? 0.34 : 0.42;
    return k < 0.5 ? 0.0 : k < 1.5 ? 0.17 : k < 2.5 ? 0.36 : k < 13.5 ? 0.0 : k < 14.5 ? 0.24 : k < 16.5 ? 0.34 : k < 17.5 ? 0.20 : 0.07;
  }`;
const STONE = /* glsl */`
  uniform vec3 uRockLit, uRockWarm; ${WILD}
  void main() {
    int id = gl_InstanceID % int(uGrid.y * uGrid.y); vec2 cell = vec2(id % int(uGrid.y), id / int(uGrid.y)), g = mod(floor(aSpot.xy / uGrid.x + 0.5) + cell, 1024.0);
    vec4 r1 = hash4(vec3(g, 151.0)), r2 = hash4(vec3(g, 163.0)), A, B; vec2 q = aSpot.xy + (cell + r1.xy) * uGrid.x; look(q, A, B); if (r1.z > chance(A.a, true) * uDense) { away(); return; }
    vec3 up = onFace(q), root = up * (RP + heightAt(q)); float d = distance(root, uCam), grow = (1.0 - smoothstep(uGrid.z * 0.7, uGrid.z, d)) * aPage.w * smoothstep(1.0, 3.5, d); if (grow < 0.02) { away(); return; }
    float s = (0.16 + 0.34 * r1.w + 0.75 * pow(r2.x, 5.0)) * (A.a > 17.5 ? 1.7 : 1.0) * grow, a = r2.y * 6.2832; vec3 ax = normalize(onFace(q + vec2(1.0, 0.0)) - up), ay = cross(up, ax);
    vec3 P = position; vec4 v = hash4(P * 7.3 + vec3(g, 1.0)); P *= 0.78 + 0.5 * v.x; P.y = P.y * (0.45 + 0.4 * r2.z) + 0.16; P.x *= 0.8 + 0.7 * r2.w;
    float ca = cos(a), sa = sin(a); vec3 X = ax * ca + ay * sa, Z = ay * ca - ax * sa, p = root + (X * P.x + up * P.y + Z * P.z) * s, n = normalize(X * normal.x + up * normal.y + Z * normal.z);
    vec3 c = mix(mix(uRockLit, uRockWarm, smoothstep(0.0, 0.25, A.r - A.g + 0.1)), A.rgb, 0.22) * (0.80 + 0.36 * r2.w) * mix(0.72, 1.12, smoothstep(-0.1, 0.8, normal.y)); c = mix(c, A.rgb * 0.8, smoothstep(0.30, 0.0, P.y) * 0.6);   // moss and grass at its foot
    lighten(c, root, p, n, up, 0.0); vLit *= mix(0.62, 1.08, smoothstep(-0.05, 0.5, dot(n, uSun)));
    vec3 transformed = p;
${TAIL}`;
// A shrub: leaf clumps that face the camera (the same sheet as the trees'), round a small dark core.
const SHRUB = /* glsl */`
  attribute vec4 aLeaf; varying vec3 vLeaf; varying float vTone; ${WILD}
  void main() {
    vLeaf = vec3(0.0); int id = gl_InstanceID % int(uGrid.y * uGrid.y); vec2 cell = vec2(id % int(uGrid.y), id / int(uGrid.y)), g = mod(floor(aSpot.xy / uGrid.x + 0.5) + cell, 1024.0);
    vec4 r1 = hash4(vec3(g, 211.0 + uGrid.w)), r2 = hash4(vec3(g, 223.0 + uGrid.w)), A, B; vec2 q = aSpot.xy + (cell + r1.xy) * uGrid.x; look(q, A, B); float k = A.a; vec3 size = vec3(0.0), tone = vec3(1.0);
    if (uGrid.w < 6.5) {   // wild ones
      if (r1.z > chance(k, false) * uDense) { away(); return; }
      size = vec3(0.95, 1.05, 0.95) * (0.50 + 0.85 * r1.w * r1.w) * (k > 15.5 && k < 16.5 ? 1.25 : 1.0) * (k > 16.5 ? 0.6 : 1.0); bool dry = k > 1.5 && k < 2.5; A.rgb = mix(A.rgb * vec3(0.66, 0.84, 0.66), dry ? vec3(0.170, 0.225, 0.085) : vec3(0.085, 0.215, 0.050), dry ? 0.72 : 0.60);
    } else {               // in rows
      size = k == 6.0 ? vec3(0.52, 0.46, 0.52) : k == 7.0 ? vec3(0.70, 1.00, 0.70) : k == 12.0 ? vec3(0.86, 0.62, 0.86) : vec3(0.0); if (size.x == 0.0) { away(); return; }
      q += B.ba; size *= 0.85 + 0.3 * r1.w;
      A.rgb = k == 7.0 ? vec3(0.185, 0.330, 0.075) : k == 12.0 ? vec3(0.150, 0.330, 0.075) : vec3(0.150, 0.300, 0.085);
    }
    vec3 up = onFace(q), root = up * (RP + heightAt(q) - 0.05); float d = distance(root, uCam), grow = (1.0 - smoothstep(uGrid.z * 0.7, uGrid.z, d)) * aPage.w * smoothstep(1.0, 3.5, d); if (grow < 0.02) { away(); return; }
    vec3 ax = normalize(onFace(q + vec2(1.0, 0.0)) - up), ay = cross(up, ax); float a = r2.y * 6.2832, ca = cos(a), sa = sin(a); vec3 X = ax * ca + ay * sa, Z = ay * ca - ax * sa;
    vec3 P = position * size * grow, p = root + X * P.x + up * P.y + Z * P.z, n = normalize(X * normal.x + up * normal.y + Z * normal.z), transformed = p;
    float ph = r2.x * 6.3 + aLeaf.w * 1.7, gu = gust(q);
    vec3 c = A.rgb * tone * (0.82 + 0.36 * r2.w), key, shade; float e = dot(up, uSun), h = length(p) - RP, dist = distance(p, uCam); dayLight(e, key, shade);
    vSunAt = farShade(root, up) * cloudSun(root, 0.5); vTone = (0.72 * dot(n, uSun) + 0.38 * dot(n, up)) * 0.46 + 0.42; vLit = inAir(c * key, p, dist, h); vDim = inAir(c * shade, p, dist, h); vUpV = (viewMatrix * vec4(n, 0.0)).xyz;
    #include <project_vertex>
    if (aLeaf.z > 0.0) {
      float w = aLeaf.z * max(size.x, size.y) * grow * 1.15, t = 0.4 * (aLeaf.w - 1.5) + 0.07 * sin(uTime * 1.6 + ph); vec2 o = vec2(aLeaf.x * cos(t) - aLeaf.y * sin(t), aLeaf.x * sin(t) + aLeaf.y * cos(t)) * w;
      mvPosition.xy += o + vec2(gu * 0.10 * P.y, 0.0); mvPosition.z += w * 0.3; gl_Position = projectionMatrix * mvPosition; float cellId = mod(aLeaf.w, 3.0); vLeaf = vec3((vec2(mod(cellId, 2.0), 1.0 - floor(cellId / 2.0)) + aLeaf.xy * 0.485 + 0.5) * 0.5, 1.0);
    }
    vec3 transformedNormal = (viewMatrix * vec4(up, 0.0)).xyz; vec4 worldPosition = vec4(transformed, 1.0);
    #include <shadowmap_vertex>
  }`;
const SHRUB_FRAG = /* glsl */`${FRAG_PARS}
  uniform sampler2D uLeaf; varying vec3 vLeaf; varying float vTone;
  void main() {
    float leaf = -0.12, a = 1.0; if (vLeaf.z > 0.5) { vec4 t = texture(uLeaf, vLeaf.xy); a = clamp((t.a - 0.5) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0); if (a < 0.04) discard; leaf = t.r - 0.5; }
    float sun = vSunAt * getShadowMask(), t = vTone + leaf * 0.62; t = mix(t * 0.62, t, 0.35 + 0.65 * sun); vec3 c = mix(vDim, vLit, 0.45 + 0.55 * sun);
    c = mix(mix(vDim * vec3(0.66, 0.80, 0.86), c, 0.22), c, smoothstep(0.38, 0.46, t)); c = mix(c, c * vec3(1.42, 1.28, 0.96), smoothstep(0.64, 0.72, t) * (0.35 + 0.65 * sun));
    gl_FragColor = vec4(c, a); gInfo = vec4(normalize(vUpV).xy * 0.5 + 0.5, 0.25, 1.0);
  }`;
// Stamps nothing grows on: roads and runways (any mesh, by its place in the world), and footprints given on the face.
const STAMP_VERT = /* glsl */`
  uniform vec4 uPage; uniform mat3 uFaceIn; uniform float uFlat;
  void main() { vec2 q = position.xy; if (uFlat < 0.5) { vec3 p = transpose(uFaceIn) * (modelMatrix * vec4(position, 1.0)).xyz; q = p.z > 0.0 ? (atan(p.xy / p.z) * ${F1(4 / Math.PI)} + 1.0) * ${F1(FACE / 2)} : vec2(-1e5); }
    gl_Position = vec4((q - uPage.xy) / uPage.z * 2.0 - 1.0, 0.0, 1.0); }`;
// The painted fields round the home strip (fields() in view/world3d.js) lie on the ground like a road: what grows on each, by its metres along and beside the strip. Where bales lie the
// field has been mown; corn and sunflowers have models of their own there (decor.js).
const HOME_FIELDS = [[70, 165, 125, 215, 13], [-130, -30, 115, 190, 13], [-430, -330, -70, 10, 13], [430, 520, 30, 100, 3], [-330, -240, -85, -25, 3], [560, 650, -120, -40, 3]];
const SOW_VERT = STAMP_VERT.replace('void main() {', 'attribute float aKind; varying float vKind; void main() { vKind = aKind;'), SOW_FRAG = `${INFO_OUT} varying float vKind; uniform float uAdd; uniform vec3 uWheat, uHay;
  void main() { float on = step(0.5, vKind); if (uAdd < 0.5) { gl_FragColor = vec4(1.0 - on, 1.0 - on, 1.0 - on, 0.0); gInfo = vec4(1.0); } else { gl_FragColor = vec4(sqrt(vKind > 8.0 ? uHay : uWheat), vKind / 255.0) * on; gInfo = vec4(0.0); } }`;   // first wiped, then sown: the height stays
function sown(mesh) {   // the field mesh with what grows on it, or null if it is something else
  const P = mesh.geometry.attributes.position, v = new THREE.Vector3(), K = new Float32Array(P.count); let any = false;
  for (let i = 0; i < P.count; i += 3) { let s = 0, w = 0; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, i + j); s += sOfDir(v.x, v.y, v.z) / 3; w += wOfDir(v.x, v.y, v.z) / 3; } const f = HOME_FIELDS.find(q => s > q[0] && s < q[1] && w > q[2] && w < q[3]); if (f) { any = true; K.fill(f[4], i, i + 3); } }
  if (!any) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('aKind', new THREE.BufferAttribute(K, 1)); return g;
}
const STAMP_FRAG = `${INFO_OUT} void main() { gl_FragColor = vec4(0.0); gInfo = vec4(0.0); }`;   // (blended so that only the kind is wiped out, the colour and the height stay)

// ---- Shapes
function shape(parts) {   // [{ p: [x, y, z], n, c: [r, g, b, a] } × 3] → a geometry
  const g = new THREE.InstancedBufferGeometry(), v = parts.flat();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flatMap(q => q.p), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.flatMap(q => q.n), 3)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(v.flatMap(q => q.c), 4)); return g;
}
const tri = (a, b, c, col) => { const A = new THREE.Vector3(...a), n = new THREE.Vector3(...b).sub(A).cross(new THREE.Vector3(...c).sub(A)).normalize(), f = Array.isArray(col[0]) ? col : [col, col, col]; return [a, b, c].map((p, i) => ({ p, n: [n.x, n.y, n.z], c: f[i] })); };
// A leaf: goes out from the stem at a height, rises, then hangs over. n pieces, tapering.
function leaf(out, y, turn, L, W, rise, drop, lo, hi, n = 3) {
  const c = Math.cos(turn), s = Math.sin(turn), at = (t, w) => { const x = L * (t - 0.18 * t * t), h = y + rise * t - drop * t * t; return [c * x - s * w, h, s * x + c * w]; }, wide = t => W * (t < 0.3 ? 0.55 + t * 1.5 : 1.0 - (t - 0.3) / 0.7) * 0.5, mix = t => lo.map((v, i) => v + (hi[i] - v) * t);
  for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, a = at(t0, -wide(t0)), b = at(t0, wide(t0)), e = at(t1, wide(t1)), f = at(t1, -wide(t1)); out.push(tri(a, b, e, [mix(t0), mix(t0), mix(t1)])); if (i < n - 1) out.push(tri(a, e, f, [mix(t0), mix(t1), mix(t1)])); }
}
function stem(out, h, w, lo, hi) { for (let i = 0; i < 3; i++) { const a = i * 2.094, b = a + 2.094, A = [Math.cos(a) * w, 0, Math.sin(a) * w], B = [Math.cos(b) * w, 0, Math.sin(b) * w], C = [Math.cos(b) * w * 0.6, h, Math.sin(b) * w * 0.6], D = [Math.cos(a) * w * 0.6, h, Math.sin(a) * w * 0.6]; out.push(tri(A, C, B, [lo, hi, lo]), tri(A, D, C, [lo, hi, hi])); } }
function cornShape() {
  const o = [], r = rng(5), lo = [0.52, 0.60, 0.50, 1], hi = [1.25, 1.18, 0.80, 1]; stem(o, 1.95, 0.045, lo, [1.0, 1.0, 0.8, 1]);
  for (let i = 0; i < 9; i++) leaf(o, 0.22 + i * 0.19, i * 2.6 + r() * 0.7, 1.05 - i * 0.05, 0.27 - i * 0.008, 0.62, 0.92 - i * 0.045, lo, hi);
  for (let i = 0; i < 3; i++) leaf(o, 1.9, i * 2.09 + 0.4, 0.13, 0.035, 0.34, 0.08, [0.42, 0.40, 0.13, 0], [0.62, 0.50, 0.20, 0], 1);                                                                  // tassel
  for (const [y, a] of [[1.05, 0.6]]) { const c = Math.cos(a), s = Math.sin(a), at = (h, k) => [0, 1, 2].map(i => { const q = i * 2.094; return [c * (0.10 + h * 0.18) + Math.cos(q) * k, y + h, s * (0.10 + h * 0.18) + Math.sin(q) * k]; }), A = at(0, 0.035), B = at(0.17, 0.05), T2 = [c * 0.16, y + 0.29, s * 0.16]; const cob = [0.80, 0.56, 0.12, 0], husk = [0.95, 0.95, 0.7, 1]; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; o.push(tri(A[i], B[i], B[j], [husk, husk, husk]), tri(A[i], B[j], A[j], husk), tri(B[i], T2, B[j], cob)); } }   // cobs
  return shape(o);
}
function sunflowerShape() {
  const o = [], lo = [0.055, 0.115, 0.030, 0], hi = [0.165, 0.290, 0.070, 0]; stem(o, 1.42, 0.035, lo, hi);
  for (let i = 0; i < 6; i++) leaf(o, 0.35 + i * 0.16, i * 2.4, 0.52 - i * 0.03, 0.34, 0.26, 0.42, lo, hi, 2);
  // The head: petals round a brown disc, nodding a little.
  const C = [0, 1.50, 0.10], up = [0, 0.80, -0.60], N = 13, gold = [0.90, 0.52, 0.035, 0], pale = [0.98, 0.70, 0.09, 0], brown = [0.115, 0.055, 0.022, 0], dark = [0.20, 0.10, 0.04, 0], at = (a, q, z = 0) => [Math.cos(a) * q, C[1] + Math.sin(a) * q * up[1] + z * 0.6, C[2] + Math.sin(a) * q * up[2] + z * 0.8];
  for (let i = 0; i < N; i++) { const a = i / N * 6.2832, w = 4.3 / N; o.push(tri(at(a - w, 0.13), at(a, 0.33 + (i % 2) * 0.03, -0.02), at(a + w, 0.13), [gold, pale, gold]), tri(at(0, 0, 0.035), at(a - w, 0.145, 0.01), at(a + w, 0.145, 0.01), [dark, brown, brown])); }
  return shape(o);
}
function stoneShape() {
  const src = new THREE.IcosahedronGeometry(1, 0), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); return g;
}
function shrubShape(cards, seed) {
  const r = rng(seed), pos = [], nor = [], card = [], idx = [], core = new THREE.IcosahedronGeometry(1, 0).attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < core.count; i++) { v.fromBufferAttribute(core, i); pos.push(v.x * 0.62, Math.max(0, v.y * 0.55 + 0.5), v.z * 0.62); v.normalize(); nor.push(v.x, v.y, v.z); card.push(0, 0, 0, 0); idx.push(i); }
  for (let i = 0; i < cards; i++) {
    const a = i * 2.4 + r() * 0.5, y = i / (cards - 1), q = Math.sqrt(Math.max(0, 1 - y * y)) * 0.78, o = pos.length / 3; v.set(Math.cos(a) * q, y * 0.95 + 0.12, Math.sin(a) * q).normalize();
    for (let j = 0; j < 4; j++) { pos.push(Math.cos(a) * q, 0.26 + y * 0.68, Math.sin(a) * q); nor.push(v.x, v.y, v.z); card.push(j === 1 || j === 2 ? 1 : -1, j > 1 ? 1 : -1, 0.40 + r() * 0.16, Math.floor(r() * 3)); }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(card, 4)); g.setIndex(idx); return g;
}
function bladeShape(n, Y) {   // Y: where along a blade its cross lines lie
  const at = [], idx = [], m = Y.length;
  for (let b = 0; b < n; b++) { const o = at.length / 3; for (let i = 0; i < m; i++) at.push(-1, Y[i], b, 1, Y[i], b); at.push(0, 1, b); for (let i = 0; i < m - 1; i++) { const k = o + 2 * i; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); } idx.push(o + 2 * m - 2, o + 2 * m - 1, o + 2 * m); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('aBlade', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(at.length), 3)); g.setIndex(idx); return g;
}

// ---- The layers. cut: pieces along a page (small pieces are left out sooner when they are out of sight); n: cells along a piece; blades or a shape; reach in metres; only: the kinds it needs on a page.
const ROWS = [6, 7, 12], WILDS = [1, 2, 14, 15, 16, 17, 18], bits = l => l.reduce((a, k) => a | 1 << k, 0), STALKS = bits([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17]);
const LAYERS = [
  { name: 'near', cut: 4, n: 18, reach: 46, only: STALKS, vert: BLADE, geo: () => bladeShape(9, [0, 0.42, 0.78]) },
  { name: 'middle', cut: 2, n: 22, reach: 140, only: STALKS, vert: BLADE, geo: () => bladeShape(8, [0, 0.6]) },
  { name: 'far', cut: 1, n: 26, reach: FAR, only: STALKS, vert: BLADE, geo: () => bladeShape(8, [0, 0.6]) },
  { name: 'corn', cut: 3, n: 22, reach: 72, only: bits([4]), vert: PLANT, kind: 4, geo: cornShape },
  { name: 'sunflower', cut: 3, n: 22, reach: 82, only: bits([5]), vert: PLANT, kind: 5, geo: sunflowerShape },
  { name: 'stones', cut: 1, n: 14, reach: 300, only: bits(WILDS), vert: STONE, geo: stoneShape },
  { name: 'shrubs', cut: 1, n: 11, reach: 380, only: bits(WILDS), vert: SHRUB, frag: SHRUB_FRAG, geo: () => shrubShape(13, 3) },
  { name: 'rows', cut: 3, n: 20, reach: 105, only: bits(ROWS), vert: SHRUB, frag: SHRUB_FRAG, geo: () => shrubShape(6, 8) },
];

const COUNTS = 64, COUNT_FRAG = /* glsl */`
  uniform highp sampler2D uAtA; uniform int uSlots[${COUNTS}];
  void main() {   // how often each kind (in alpha) grows on a page; from 7 dots on it counts
    int n[32]; for (int i = 0; i < 32; i++) n[i] = 0; int s = uSlots[int(gl_FragCoord.x)]; ivec2 o = ivec2(s % ${GRID}, s / ${GRID}) * ${PX};
    for (int y = 0; y < ${PX}; y++) for (int x = 0; x < ${PX}; x++) n[int(texelFetch(uAtA, o + ivec2(x, y), 0).a * 255.0 + 0.5) & 31]++;
    int k = 0; for (int i = 1; i < 24; i++) if (n[i] > 6) k |= 1 << i;
    gl_FragColor = vec4(ivec4(k, k >> 8, k >> 16, 255) & 255) / 255.0;
  }`;
const DRYNESS = { desert: 1, rock: 0.5, beach: 0.7 };
const bad = /^(tree_|fence|lamp|bench|balloon|ship|iceberg|bird|boat|junk|bridge|wall_post)|rotor|wheel/;
const Y = new THREE.Vector3(0, 1, 0);

export class Cover {
  constructor(renderer, { terrain, decor }) {
    this.renderer = renderer; this.terrain = terrain; this.decor = decor; this.pages = new Map(); this.free = null; this.list = []; this.look = []; this.tick = 0; this.on = true; this.last = new THREE.Vector3(1e9, 0, 0); this.stats = {}; this.asked = []; this.reading = false;
    this.faces = [0, 1, 2, 3, 4, 5].map(f => { const v3 = (a, b) => new THREE.Vector3(...faceDir(f, a, b)), n = v3(0, 0), u = v3(1, 0).multiplyScalar(Math.SQRT2).sub(n), v = v3(0, 1).multiplyScalar(Math.SQRT2).sub(n); return { n, u, v, m: new THREE.Matrix3().set(u.x, v.x, n.x, u.y, v.y, n.y, u.z, v.z, n.z) }; });
    this.group = new THREE.Group(); this.group.matrixWorldAutoUpdate = false; this.frustum = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.ball = new THREE.Sphere(); this.v = new THREE.Vector3(); this.stage = new THREE.Scene(); this.eye = new THREE.Camera();
    this.uPage = { value: new THREE.Vector4() }; this.uDesert = { value: new THREE.Vector4() }; this.uTundra = { value: new THREE.Vector4() };
    this.shared = { ...paintUniforms, ...cover, uAtA: { value: null }, uAtB: { value: null }, uFaces: { value: this.faces.map(f => f.m) }, uRockLit: land.uRockLit, uRockWarm: land.uRockWarm };
    this.layers = LAYERS.map((L, k) => this.layer(L, k));
  }
  layer(L, k) {
    const geo = L.geo(), per = L.n * L.n, cap = Math.ceil(SLOTS * L.cut * L.cut * (L.reach < 100 ? 0.35 : L.reach < 200 ? 0.6 : 1)), spot = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4, false, per), page = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4, false, per);
    spot.setUsage(THREE.DynamicDrawUsage); page.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aSpot', spot); geo.setAttribute('aPage', page); geo.instanceCount = 0;
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), u = { uGrid: { value: new THREE.Vector4(PAGE / L.cut / L.n, L.n, L.reach, k) }, uKind: { value: L.kind || 0 } }, leafy = L.frag === SHRUB_FRAG;
    if (leafy) mat.alphaToCoverage = true;
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, this.shared, u); sh.vertexShader = HEAD + L.vert; sh.fragmentShader = L.frag || FRAG; };
    mat.customProgramCacheKey = () => 'anime-cover-' + (L.vert === BLADE ? 'blade' : L.vert === PLANT ? 'plant' : L.vert === STONE ? 'stone' : 'shrub');
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.userData.cover = true; this.group.add(mesh);
    return { ...L, per, cap, spot, page, mesh, size: PAGE / L.cut };
  }
  leave() { for (const p of this.pages.values()) p.dead = true; this.pages.clear(); this.asked.length = 0; this.free = null; this.atlas?.dispose(); this.atlas = null; for (const t of this.tiles?.values() || []) t.dispose(); this.tiles = null; }

  make() {
    const S = GRID * PX, rt = this.atlas = new THREE.WebGLRenderTarget(S, S, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, samples: 0 });
    rt.textures[0].type = THREE.UnsignedByteType; rt.textures[0].minFilter = rt.textures[0].magFilter = THREE.NearestFilter; this.shared.uAtA.value = rt.textures[0]; this.shared.uAtB.value = rt.textures[1];
    this.free = Array.from({ length: SLOTS }, (_, i) => SLOTS - 1 - i); this.tiles = new Map();
    if (this.ground) return;
    this.ground = new THREE.Mesh(new THREE.BufferGeometry(), coverMaterial({ uPage: this.uPage, uDesert: this.uDesert, uTundra: this.uTundra })); this.ground.frustumCulled = false;
    const stamp = flat => new THREE.ShaderMaterial({ vertexShader: STAMP_VERT, fragmentShader: STAMP_FRAG, uniforms: { uPage: this.uPage, uFaceIn: this.uFaceIn ||= { value: new THREE.Matrix3() }, uFlat: { value: flat } }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor });
    this.flatMat = stamp(1); this.roadMat = stamp(0);
    this.uSlots = { value: new Array(COUNTS).fill(0) }; this.counter = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: COUNT_FRAG, uniforms: { uSlots: this.uSlots, uAtA: this.shared.uAtA }, depthTest: false, depthWrite: false })); this.counter.frustumCulled = false;
    const sow = add => new THREE.ShaderMaterial({ vertexShader: SOW_VERT, fragmentShader: SOW_FRAG, uniforms: { uPage: this.uPage, uFaceIn: this.uFaceIn, uFlat: { value: 0 }, uAdd: { value: add }, uWheat: land.uWheat, uHay: land.uHay }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
      blendSrc: add ? THREE.OneFactor : THREE.ZeroFactor, blendDst: add ? THREE.OneFactor : THREE.SrcColorFactor, blendSrcAlpha: add ? THREE.OneFactor : THREE.ZeroFactor, blendDstAlpha: add ? THREE.OneFactor : THREE.SrcAlphaFactor });
    this.sowMats = [sow(0), sow(1)]; this.sownAs = new Map(); this.stamps = []; this.stage.matrixWorldAutoUpdate = false;
  }

  // Footprints of everything that stands on a tile, as flat rectangles on its face.
  prints(it) {
    let g = this.tiles.get(it.t.id); if (g) return g;
    const F = this.faces[it.t.f], pos = [], idx = [], q = new THREE.Quaternion(), qy = new THREE.Quaternion(), p = new THREE.Vector3(), on = v => { const z = v.dot(F.n); return [(Math.atan(v.dot(F.u) / z) * 4 / Math.PI + 1) * FACE / 2, (Math.atan(v.dot(F.v) / z) * 4 / Math.PI + 1) * FACE / 2, 0]; };
    const rect = (d, turn, x0, x1, z0, z1) => { q.setFromUnitVectors(Y, d).multiply(qy.setFromAxisAngle(Y, turn)); const o = pos.length / 3; for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) pos.push(...on(p.set(x, 0, z).applyQuaternion(q).addScaledVector(d, R))); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    const own = this.decor?.byTile?.get(it.t.id) || {};
    for (const [name, list] of Object.entries(own)) { const geo = this.decor.kinds[name]?.geo; if (!geo || bad.test(name)) continue; geo.boundingBox || geo.computeBoundingBox(); const b = geo.boundingBox, m = 0.92; for (const o of list) rect(o.d, o.yaw, b.min.x * o.scale.x * m, b.max.x * o.scale.x * m, b.min.z * o.scale.z * m, b.max.z * o.scale.z * m); }
    // The home strip.
    const H = M1.home, hw = M1.stripHalf + 0.4; if (new THREE.Vector3(...dirOf(0, 0)).dot(F.n) > 0.5) for (let a = H.s0; a < H.s1; a += 24) { const o = pos.length / 3, b = Math.min(H.s1, a + 24); for (const [x, z] of [[a, -hw], [b, -hw], [b, hw], [a, hw]]) pos.push(...on(p.set(...dirOf(x, z)))); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    // The launch pad with its toy railway, and the garage with the ground in front of its door, where the lessons stand.
    const L = new THREE.Vector3(...dirOfGeo(LAUNCH.lat, LAUNCH.lon)); if (L.dot(F.n) > 0.5) for (let i = 0; i < 6; i++) rect(L, i * Math.PI / 12, -25, 25, -25, 25);
    const M = garageMatrix(), gp = new THREE.Vector3().setFromMatrixPosition(M); if (gp.dot(F.n) > 0.5 * R) { const o = pos.length / 3; for (const [x, z] of [[-11, -11], [11, -11], [13, 24], [-13, 24]]) pos.push(...on(p.set(x, 0, z).applyMatrix4(M))); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.tiles.set(it.t.id, g); return g;
  }
  // Roads, strips and tracks: whatever lies on the ground as a ribbon (their materials all use polygonOffset).
  ribbons(scene) {
    if (this.roads && this.tick - this.roadsAt < 900) return this.roads; this.roadsAt = this.tick; this.roads = [];
    for (const o of scene.children) if (o !== this.terrain.land) o.traverse(m => { if (m.isMesh && m.material?.polygonOffset && m.material.polygonOffsetFactor < 0 && !m.isInstancedMesh && !m.material.transparent) this.roads.push(m); });
    return this.roads;
  }

  want(cam, camera) {   // the pages in reach, the nearest first
    const out = this.list; out.length = 0; const reach = FAR + 60;
    for (const it of this.terrain.close) {
      if (!it.hi || !it.hi.visible || it.off > reach) continue;
      const F = this.faces[it.t.f], z = cam.dot(F.n); if (z <= 0) continue; const qx = (Math.atan(cam.dot(F.u) / z) * 4 / Math.PI + 1) * FACE / 2, qy = (Math.atan(cam.dot(F.v) / z) * 4 / Math.PI + 1) * FACE / 2, bx = it.t.i * PER, by = it.t.j * PER;
      const i0 = Math.max(bx, Math.floor((qx - reach) / PAGE)), i1 = Math.min(bx + PER - 1, Math.floor((qx + reach) / PAGE)), j0 = Math.max(by, Math.floor((qy - reach) / PAGE)), j1 = Math.min(by + PER - 1, Math.floor((qy + reach) / PAGE));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const dx = Math.max(i * PAGE - qx, 0, qx - (i + 1) * PAGE), dy = Math.max(j * PAGE - qy, 0, qy - (j + 1) * PAGE), d = Math.hypot(dx, dy); if (d > reach * 1.15) continue;
        const key = (it.t.f * 1000 + i) * 1000 + j; let p = this.pages.get(key); if (p && p.geo !== it.hi.geometry) { this.drop(p); p = null; }
        if (!p) p = { key, it, i, j, slot: -1, geo: it.hi.geometry, kinds: 0, born: 0 }; p.d = d; p.seen = this.tick; out.push(p);
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }
  // The middles of a page's pieces, cut × cut of them, in the world. A page never moves, so they are worked out once and not for every picture.
  mids(p, cut) {
    const have = p.mid ||= new Map(); let m = have.get(cut); if (m) return m; have.set(cut, m = new Float64Array(3 * cut * cut)); const F = this.faces[p.f], size = PAGE / cut, c = this.v; let k = 0;
    for (let a = 0; a < cut; a++) for (let b = 0; b < cut; b++) { const u = Math.tan(((p.x + (a + 0.5) * size) / FACE * 2 - 1) * Math.PI / 4), v = Math.tan(((p.y + (b + 0.5) * size) / FACE * 2 - 1) * Math.PI / 4); c.copy(F.n).addScaledVector(F.u, u).addScaledVector(F.v, v).normalize().multiplyScalar(R + p.h); m[k++] = c.x; m[k++] = c.y; m[k++] = c.z; }
    return m;
  }
  drop(p) { p.dead = true; if (p.slot >= 0) this.free.push(p.slot); this.pages.delete(p.key); }

  // Paint one page of the map.
  paint(p, scene) {
    const r = this.renderer, it = p.it, F = this.faces[it.t.f], q0 = p.i * PAGE, q1 = p.j * PAGE, dry = [], cold = [];
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const d = faceDir(it.t.f, 2 * (q0 + a * PAGE) / FACE - 1, 2 * (q1 + b * PAGE) / FACE - 1), h = heightDir(d[0], d[1], d[2]), k = biome(d[0], d[1], d[2], h, 0.05); dry.push(DRYNESS[k] || 0); cold.push(k === 'tundra' ? 1 : 0); }
    const mid = faceDir(it.t.f, 2 * (q0 + PAGE / 2) / FACE - 1, 2 * (q1 + PAGE / 2) / FACE - 1); p.h = heightDir(mid[0], mid[1], mid[2]); p.c = new THREE.Vector3(...mid).multiplyScalar(R + p.h); p.x = q0; p.y = q1; p.f = it.t.f;
    this.uPage.value.set(q0, q1, PAGE, p.h); this.uDesert.value.fromArray(dry); this.uTundra.value.fromArray(cold); this.uFaceIn.value.copy(F.m);
    const S = this.stage.children; S.length = 0; this.ground.geometry = it.hi.geometry; S.push(this.ground);
    let k = 0; const stamp = (geo, mat, world) => { const m = this.stamps[k++] ||= new THREE.Mesh(); m.frustumCulled = false; m.geometry = geo; m.material = mat; if (world) m.matrixWorld.copy(world); else m.matrixWorld.identity(); m.renderOrder = k; S.push(m); };   // one after the other: what lies on a field cuts it out again
    const roads = [];
    for (const m of this.ribbons(scene)) { if (m.material.map && !this.sownAs.has(m.geometry)) this.sownAs.set(m.geometry, sown(m)); const f = this.sownAs.get(m.geometry); if (f) for (const q of this.sowMats) stamp(f, q, m.matrixWorld); else roads.push(m); }
    const feet = this.prints(it); if (feet.index.count) stamp(feet, this.flatMat); for (const m of roads) stamp(m.geometry, this.roadMat, m.matrixWorld);
    it.forest.traverse(m => { if (m.isMesh && !m.isInstancedMesh && m.material?.polygonOffset) stamp(m.geometry, this.roadMat, m.matrixWorld); });
    const x = p.slot % GRID * PX, y = Math.floor(p.slot / GRID) * PX, rt = this.atlas; rt.viewport.set(x, y, PX, PX); rt.scissor.set(x, y, PX, PX); rt.scissorTest = true; r.setRenderTarget(rt); r.clear(true, false, false); r.render(this.stage, this.eye); S.length = 0; this.ground.geometry = this.none ||= new THREE.BufferGeometry();
    p.kinds = -1; p.born = this.now; this.asked.push(p);   // -1: every layer looks, until `count` knows which kinds are on it
  }
  // Which kinds are on the new pages? The chip counts them itself, a dot for each page, and one small read brings the answers of all of them. (Reading the pages themselves stopped the game several times a second.)
  count() {
    if (this.reading || !this.asked.length) return; const r = this.renderer, list = this.asked.splice(0, COUNTS), at = this.uSlots.value; list.forEach((p, i) => { at[i] = p.dead ? 0 : p.slot; });
    const rt = this.sums ||= new THREE.WebGLRenderTarget(COUNTS, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }), S = this.stage.children; S.length = 0; S.push(this.counter);
    r.setRenderTarget(rt); r.render(this.stage, this.eye); S.length = 0; const buf = new Uint8Array(COUNTS * 4), done = () => { this.reading = false; }; this.reading = true;
    r.readRenderTargetPixelsAsync(rt, 0, 0, COUNTS, 1, buf).then(() => { list.forEach((p, i) => { if (!p.dead) p.kinds = buf[4 * i] | buf[4 * i + 1] << 8 | buf[4 * i + 2] << 16; }); done(); }).catch(done);
  }

  // Call before the scene is drawn. Returns the group to draw, or null (too high up, in space).
  update(scene, camera, time) {
    const cam = camera.position, alt = cam.length() - R; this.now = time; this.tick++; if (!this.on || alt > 420 || !this.terrain) return null; if (!this.free) this.make();
    const r = this.renderer, list = this.want(cam), jumped = this.last.distanceTo(cam) > 150; this.last.copy(cam); if (jumped) this.rush = 14; else if (this.rush) this.rush--;
    // The pages still missing: a few in each picture, more after a jump.
    let left = this.rush ? 24 : list.length && list.some(p => p.slot < 0 && p.d < 120) ? 6 : 2; const auto = r.shadowMap.autoUpdate, clearA = r.getClearAlpha(), col = r.getClearColor(this.col ||= new THREE.Color()), ac = r.autoClear, target = r.getRenderTarget();
    for (const p of list) {
      if (p.slot >= 0) continue; if (!left) break;
      if (!this.free.length) { let old = null; for (const q of this.pages.values()) if (q.seen < this.tick && (!old || q.seen < old.seen)) old = q; if (!old) break; this.drop(old); }
      if (left === (this.rush ? 24 : left)) { r.shadowMap.autoUpdate = false; r.autoClear = false; r.setClearColor(0x000000, 0); }
      p.slot = this.free.pop(); this.pages.set(p.key, p); this.paint(p, scene); if (jumped || this.rush) p.born = -10; left--;
    }
    this.count(); r.shadowMap.autoUpdate = auto; r.autoClear = ac; r.setClearColor(col, clearA); r.setRenderTarget(target);
    // What each layer has to draw.
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let total = 0;
    // Whole pages first: most of them lie behind the camera or beside the picture.
    const look = this.look; look.length = 0;
    for (const p of list) { if (p.slot < 0 || !p.kinds) continue; const c = this.ball.center.fromArray(this.mids(p, 1)), d = c.distanceTo(cam) + PAGE * 0.75, sink = d * d * 0.00014; c.multiplyScalar(1 - sink * 0.5 / R); this.ball.radius = PAGE * 0.87 + 14 + sink; if (this.frustum.intersectsSphere(this.ball)) look.push(p); }
    for (const L of this.layers) {
      const A = L.spot.array, B = L.page.array, half = L.size * 0.75, out = (L.reach + half) ** 2; let n = 0;
      for (const p of look) {
        if (!(p.kinds & L.only) || p.d > L.reach) continue; const grown = Math.min(1, (time - p.born) / 0.7), M = this.mids(p, L.cut); let k = 0;
        for (let a = 0; a < L.cut; a++) for (let b = 0; b < L.cut; b++, k += 3) {
          const dx = M[k] - cam.x, dy = M[k + 1] - cam.y, dz = M[k + 2] - cam.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > out || n >= L.cap) continue;
          const sink = d2 * 0.00014; this.ball.center.set(M[k], M[k + 1], M[k + 2]).multiplyScalar(1 - sink * 0.5 / R); this.ball.radius = half + 4 + sink * 0.5 + L.size * 0.12; if (!this.frustum.intersectsSphere(this.ball)) continue;
          A[4 * n] = p.x + a * L.size; A[4 * n + 1] = p.y + b * L.size; A[4 * n + 2] = p.slot; A[4 * n + 3] = p.f; B[4 * n] = p.x; B[4 * n + 1] = p.y; B[4 * n + 2] = p.h; B[4 * n + 3] = grown; n++;
        }
      }
      L.mesh.visible = n > 0 && !L.hide; L.mesh.geometry.instanceCount = n * L.per; if (!n) continue; total += n * L.per;
      for (const at of [L.spot, L.page]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; } this.stats[L.name] = n;
    }
    this.stats.plants = total; this.stats.pages = this.pages.size;
    return this.group;
  }
}
