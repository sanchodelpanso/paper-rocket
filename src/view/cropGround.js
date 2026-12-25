// Fields a country is known for, painted on the ground in both looks (fields.js, anime/ground.js): Holland's tulips, Provence's lavender, vines from
// Porto to Georgia, olive groves round the Mediterranean, sunflowers, and rapeseed in the north; in Asia rice in flooded paddies, tea and date palms (rice on hillsides: asiaGround.js). Pure GLSL, needs nothing from the shader around it.
//   fieldCrop(g, r): which one grows in a field with the random number r (0 … 1), 0 for the usual wheat, hay and so on. g: a place in the Earth's own
//     axes, unit length. The share of such fields falls off at a region's border, so there is no line on the ground.
//   cropPaint(kind, p, r, near, mid): its colour. p: metres across the field, rows run along x; near, mid: how well rows and bands can be seen (0 … 1).
import * as THREE from 'three';

const BOXES = [   // [crop, share, lat a, b, lon a, b]
  [1, 0.8, 51.7, 53.3, 4.2, 6.9],                                                                                                  // tulips
  [2, 0.7, 43.3, 44.8, 4.3, 6.7],                                                                                                  // lavender
  [3, 0.7, 44.4, 45.7, -0.9, 0.8], [3, 0.55, 46.2, 49.5, 3.6, 5.3], [3, 0.6, 49, 50.3, 7.3, 8.8], [3, 0.65, 42.7, 44.1, 10.4, 12.5], [3, 0.6, 42, 42.8, -3.3, -1.2],   // vines: Bordeaux, Burgundy and Champagne, the Rhine, Tuscany, Rioja
  [3, 0.7, 40.7, 41.6, -8.4, -6.4], [3, 0.5, 44.5, 45.2, 7.5, 9.2], [3, 0.6, 43, 43.9, 1.8, 4], [3, 0.55, 45.9, 48, 27.8, 29.8], [3, 0.6, 41.3, 42.2, 44, 46.6],     // the Douro, Piedmont, Languedoc, Moldova, Georgia
  [4, 0.7, 36.8, 38.5, -6.3, -2.8], [4, 0.65, 40.1, 41.7, 15.4, 18.5], [4, 0.6, 36.3, 39.5, 21, 24.2], [4, 0.55, 37.2, 39.7, 26.6, 29.2], [4, 0.5, 37.5, 39.2, -8.6, -6.9],   // olives: Andalusia, Apulia, Greece, Turkey, Alentejo
  [5, 0.42, 46.3, 50.2, 29.8, 41], [5, 0.45, 45.8, 47.7, 17.8, 22.2], [5, 0.45, 43, 45.1, 23.2, 28.7], [5, 0.45, 43.3, 44.5, -0.6, 1.8], [5, 0.4, 41, 42.4, -5.8, -3.3],   // sunflowers: Ukraine, Hungary, the lower Danube, Gascony, Castile
  [6, 0.38, 51.8, 54.5, 8.3, 15], [6, 0.36, 50.8, 54.2, 15, 22.6], [6, 0.36, 51.3, 53.8, -2.6, 1.2], [6, 0.42, 54.6, 57.4, 8.2, 14.4], [6, 0.32, 48.5, 50.5, -0.5, 3.6],   // rapeseed: Germany, Poland, England, Denmark and Scania, the north of France
];
const EAST = [   // the same for Asia, the first that fits wins
  [2, 0.7, 42.9, 44.1, 141.8, 143.2], [6, 0.6, 24.4, 25.6, 103.4, 105.2], [6, 0.65, 36.2, 37.8, 99, 102], [3, 0.65, 42.4, 43.4, 88.2, 90.2], [3, 0.4, 38.8, 40.6, 66, 69], [5, 0.4, 49.4, 51.4, 74, 84], [2, 0.5, 33.6, 34.4, 74.3, 75.4], [2, 0.5, 34.8, 36.6, 57.6, 60.4],   // lavender in Hokkaido, rapeseed in Yunnan and Qinghai, vines at Turpan and Samarkand, sunflowers in the Altai, saffron in Kashmir and Khorasan
  [9, 0.45, 25.9, 27.9, 92.4, 95.8], [9, 0.5, 24.8, 27.9, 116.8, 119.6], [9, 0.8, 34.5, 35.3, 137.6, 138.7], [9, 0.75, 9.4, 11.8, 76.1, 77.6], [9, 0.85, 6.5, 7.4, 80.3, 81.1], [9, 0.7, 26.5, 27.3, 87.9, 88.9], [9, 0.45, 29.7, 30.6, 119.2, 120.5],   // tea: Assam, Fujian, Shizuoka, Munnar, Ceylon, Darjeeling, Longjing
  [8, 0.6, 29.8, 33, 43.6, 48.4], [8, 0.7, 24, 26, 48.4, 56.4], [8, 0.55, 0.8, 5.4, 99.6, 104.2], [8, 0.5, 9, 12.4, 75.2, 76.6], [8, 0.4, 6.4, 8.6, 124, 126],                                                                          // date palms on the Tigris and in the oases, oil palms in Malaya, coconuts in Kerala and Mindanao
  [7, 0.7, 21.9, 31.8, 103.6, 121.6], [7, 0.75, 31, 41, 129.8, 141.6], [7, 0.7, 34.4, 38.2, 126, 128.4], [7, 0.85, 8.6, 21.7, 104, 108.8], [7, 0.8, 10.6, 18.4, 99.2, 105.6], [7, 0.75, 15.8, 22.8, 94, 97], [7, 0.75, 21.6, 27.8, 86, 95.8], [7, 0.35, 24.4, 27.4, 80, 86],   // rice
  [7, 0.6, 9.8, 17.6, 78.4, 82.4], [7, 0.8, -8.9, -5.8, 105.6, 115.9], [7, 0.8, 14.4, 18.6, 120, 122], [7, 0.75, 22.4, 25.1, 119.9, 121.2], [7, 0.6, 6.4, 9.2, 79.6, 81.8], [7, 0.6, 2.4, 4.6, 97.8, 99.8], [7, 0.3, 43, 47.6, 124, 133],
];
const SOUTH = [   // and for Africa
  [3, 0.65, -34.2, -32.7, 18.4, 20.2], [6, 0.5, -34.7, -33.8, 20.2, 21.6], [4, 0.65, 34, 37.2, 8.8, 11.3], [4, 0.45, 31.2, 34.6, -8.8, -4.4], [4, 0.4, 35.4, 36.9, 2.6, 6.4],                                    // vines and rapeseed at the Cape, olives in Tunisia, Morocco and Kabylia
  [9, 0.72, -0.9, 0.4, 34.7, 35.9], [9, 0.6, -1.2, 0, 36.6, 37.7], [9, 0.72, -16.5, -15.6, 34.8, 36], [9, 0.36, -3, -1.3, 29, 30.7], [5, 0.34, -29, -25.8, 25, 29], [5, 0.3, -7.4, -4, 33.8, 36.6],            // tea in Kenya, Malawi and Rwanda, sunflowers on the Highveld and in Tanzania
  [7, 0.6, -21.6, -17.6, 46, 48.4], [7, 0.45, 13.4, 16, -6, -3.4], [7, 0.4, 15.9, 16.8, -16.6, -14.4], [7, 0.32, 30.7, 31.6, 30, 32.2], [7, 0.4, 7.2, 10.4, -13.6, -10.6],                                       // rice: Madagascar, Mali, Senegal, the Nile's delta, Guinea
  [8, 0.3, 17, 30.4, 30.2, 33.6], [8, 0.36, 4.4, 7.2, -8, 9.4], [8, 0.4, -4, -0.8, 39, 41], [5, 0.3, 11.2, 13.4, 36.6, 40],                                                                                       // date palms on the Nile, oil palms on the coast of Guinea, coconuts by Mombasa, yellow niger seed in Ethiopia
];
const f1 = v => (Number.isInteger(v) ? v + '.0' : String(v));
const lin = hex => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
export const CROP_GLSL = /* glsl */`
  const vec4 CROP_BOX[${BOXES.length}] = vec4[${BOXES.length}](${BOXES.map(b => `vec4(${b.slice(2).map(f1).join(', ')})`).join(', ')});
  const vec2 CROP_IS[${BOXES.length}] = vec2[${BOXES.length}](${BOXES.map(b => `vec2(${f1(b[0])}, ${f1(b[1])})`).join(', ')});
  const vec4 EAST_BOX[${EAST.length}] = vec4[${EAST.length}](${EAST.map(b => `vec4(${b.slice(2).map(f1).join(', ')})`).join(', ')});
  const vec2 EAST_IS[${EAST.length}] = vec2[${EAST.length}](${EAST.map(b => `vec2(${f1(b[0])}, ${f1(b[1])})`).join(', ')});
  const vec4 SOUTH_BOX[${SOUTH.length}] = vec4[${SOUTH.length}](${SOUTH.map(b => `vec4(${b.slice(2).map(f1).join(', ')})`).join(', ')});
  const vec2 SOUTH_IS[${SOUTH.length}] = vec2[${SOUTH.length}](${SOUTH.map(b => `vec2(${f1(b[0])}, ${f1(b[1])})`).join(', ')});
  float cropHash(float x) { return fract(sin(x * 127.1 + 11.7) * 43758.5453); }
  float fieldCrop(vec3 g, float r) {
    float la = asin(clamp(g.z, -1.0, 1.0)) * 57.29578, lo = atan(g.y, g.x) * 57.29578;
    if (lo > -18.0 && la < 37.4 && (la < 12.0 ? lo < 52.0 : lo < 34.0 || (la < 16.0 && lo < 41.0)) && !(la > 36.0 && (lo < -1.0 || lo > 11.5))) {   // Africa
      for (int i = 0; i < ${SOUTH.length}; i++) {
        vec4 b = SOUTH_BOX[i]; if (la < b.x - 0.35 || la > b.y + 0.35) continue; vec2 q = smoothstep(vec2(-0.35), vec2(0.35), vec2(min(la - b.x, b.y - la), min(lo - b.z, b.w - lo)));
        if (r < SOUTH_IS[i].y * q.x * q.y) return SOUTH_IS[i].x;
      }
      return 0.0;
    }
    if (lo > 43.5 && la < 52.0 && (lo > 47.5 || la < 36.0)) {
      for (int i = 0; i < ${EAST.length}; i++) {
        vec4 b = EAST_BOX[i]; if (la < b.x - 0.35 || la > b.y + 0.35) continue; vec2 q = smoothstep(vec2(-0.35), vec2(0.35), vec2(min(la - b.x, b.y - la), min(lo - b.z, b.w - lo)));
        if (r < EAST_IS[i].y * q.x * q.y) return EAST_IS[i].x;
      }
      return 0.0;
    }
    if (la < 36.0 || la > 58.0 || lo < -9.5 || lo > 47.5) return 0.0;
    for (int i = 0; i < ${BOXES.length}; i++) {
      vec4 b = CROP_BOX[i]; vec2 q = smoothstep(vec2(-0.35), vec2(0.35), vec2(min(la - b.x, b.y - la), min(lo - b.z, b.w - lo)));
      if (r < CROP_IS[i].y * q.x * q.y) return CROP_IS[i].x;
    }
    return 0.0;
  }
  vec3 cropPaint(float kind, vec2 p, float r, float near, float mid) {
    float row, k; vec3 c;
    if (kind < 1.5) {                                       // tulips: a broad band for every colour
      float b = p.y / 6.5 + r * 7.0, id = floor(b), h = cropHash(id + floor(r * 97.0)); b -= id;
      c = h < 0.24 ? ${lin('#dc4a3c')} : h < 0.44 ? ${lin('#f4c93f')} : h < 0.62 ? ${lin('#ee93b4')} : h < 0.76 ? ${lin('#f5ecd8')} : h < 0.89 ? ${lin('#a06bbd')} : ${lin('#f0913f')};
      c = mix(c, ${lin('#6f9d4c')}, (1.0 - smoothstep(0.05, 0.13, min(b, 1.0 - b))) * mid);
      row = sin(p.y * 6.2832 / 1.3); return c * (1.0 - 0.2 * smoothstep(0.2, 0.9, row) * near);
    }
    if (kind < 2.5) {                                       // lavender: round purple rows, straw between them
      row = 0.5 + 0.5 * sin(p.y * 6.2832 / 2.7); c = mix(${lin('#7f68b4')}, ${lin('#a892dc')}, smoothstep(0.5, 1.0, row) * mid + 0.4 * (1.0 - mid) + (r - 0.5) * 0.2);
      return mix(c, ${lin('#a9a470')}, (1.0 - smoothstep(0.10, 0.32, row)) * mid * 0.85);
    }
    if (kind < 3.5) {                                       // vines: narrow green rows on pale earth
      row = 0.5 + 0.5 * sin(p.y * 6.2832 / 3.1); k = mix(0.62, smoothstep(0.34, 0.58, row), mid);
      return mix(mix(${lin('#cdb185')}, ${lin('#bb9a6c')}, r), mix(${lin('#67913f')}, ${lin('#8db450')}, smoothstep(0.7, 1.0, row) * mid), k);
    }
    if (kind < 4.5) {                                       // olive groves: silver-green crowns in a grid
      vec2 q = p / 6.2, i = floor(q), o = (vec2(cropHash(i.x * 1.7 + i.y * 3.1), cropHash(i.x * 2.3 + i.y * 5.9 + 4.0)) - 0.5) * 0.24, d = fract(q) - 0.5 - o; float l = length(d);
      c = mix(${lin('#cfb277')}, ${lin('#c39a63')}, r); vec3 leaf = mix(${lin('#6d8258')}, ${lin('#a5b181')}, smoothstep(0.2, -0.25, d.x + d.y));
      c *= 1.0 - 0.3 * (1.0 - smoothstep(0.24, 0.42, length(d - vec2(0.13)))) * mid; return mix(mix(c, leaf, 0.36), mix(c, leaf, 1.0 - smoothstep(0.26, 0.31, l)), mid);
    }
    if (kind < 5.5) {                                       // sunflowers
      row = 0.5 + 0.5 * sin(p.y * 6.2832 / 2.3); vec2 q = p / vec2(1.1, 1.15), i = floor(q); float dot1 = 1.0 - smoothstep(0.16, 0.24, length(fract(q) - 0.5));
      c = mix(${lin('#eeb42c')}, ${lin('#f6cb48')}, r); c = mix(c, ${lin('#6f9040')}, (1.0 - smoothstep(0.12, 0.4, row)) * 0.75 * mid); return mix(c, ${lin('#7a4f25')}, dot1 * near * 0.55);
    }
    if (kind > 8.5) {                                       // tea: long round-clipped hedges, light on top, with dark paths between
      row = 0.5 + 0.5 * sin((p.y + 0.9 * sin(p.x / 9.0 + r * 6.0)) * 6.2832 / 2.9); c = mix(${lin('#4f8f45')}, ${lin('#8cc152')}, smoothstep(0.35, 1.0, row) * mid + 0.45 * (1.0 - mid) + (r - 0.5) * 0.2);
      return mix(c, ${lin('#3f6638')}, (1.0 - smoothstep(0.06, 0.24, row)) * mid * 0.85);
    }
    if (kind > 7.5) {                                       // palms in a grid: spiky crowns on pale ground
      vec2 q = p / 7.4, i = floor(q), o = (vec2(cropHash(i.x * 1.7 + i.y * 3.1), cropHash(i.x * 2.3 + i.y * 5.9 + 4.0)) - 0.5) * 0.16, d = fract(q) - 0.5 - o; float a = atan(d.y, d.x), l = length(d) * (1.0 + 0.26 * sin(a * 7.0 + 6.0 * cropHash(i.x + i.y * 9.0)));
      c = mix(${lin('#cbb47c')}, ${lin('#a9b465')}, r); vec3 leaf = mix(${lin('#4d7f3d')}, ${lin('#8cb84f')}, smoothstep(0.22, -0.22, d.x + d.y));
      c *= 1.0 - 0.3 * (1.0 - smoothstep(0.24, 0.42, length(d - vec2(0.13)))) * mid; return mix(mix(c, leaf, 0.5), mix(c, leaf, 1.0 - smoothstep(0.34, 0.39, l)), mid);
    }
    if (kind > 6.5) {                                       // rice: small paddies behind low walls of earth, some a mirror with rows of seedlings, some green, some ripe
      vec2 q = p / vec2(17.0, 10.5); q.x += 0.37 * floor(q.y); vec2 i = floor(q), d = (0.5 - abs(fract(q) - 0.5)) * vec2(17.0, 10.5); float t = cropHash(i.x * 1.3 + i.y * 4.7 + r * 13.0), wet = step(0.60, t); row = 0.5 + 0.5 * sin(p.y * 6.2832 / 1.5);
      c = t < 0.13 ? ${lin('#dfc65c')} : t < 0.36 ? ${lin('#a8d15a')} : t < 0.60 ? ${lin('#7dbb4c')} : mix(${lin('#9fd0d2')}, ${lin('#bfe0da')}, cropHash(t * 7.0));
      c = mix(c, mix(c * 0.9, ${lin('#7fbb52')}, wet * 0.75), smoothstep(0.45, 0.8, row) * near); c = mix(c, ${lin('#7f8f4a')}, (1.0 - smoothstep(0.45, 0.8, min(d.x, d.y))) * mid * 0.9);
      return mix(${lin('#9ec676')}, c, 0.35 + 0.65 * mid);
    }
    row = abs(fract(p.y / 13.0) - 0.5) * 13.0;               // rapeseed: one bright yellow, with the tractor's tracks
    c = mix(${lin('#f0d532')}, ${lin('#f5e05a')}, r); return mix(c, ${lin('#a8a63c')}, (1.0 - smoothstep(0.25, 0.5, abs(row - 0.9))) * near * 0.8);
  }`;
