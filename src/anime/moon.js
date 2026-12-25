// The Moon's ground, painted: moonView.js works out how bright the ground is and how much sun it gets (craters, shadows, the
// Earth's shadow), and here that becomes a few flat tones of paint: violet shade, pale ground, cream slopes facing the sun, with
// brush marks and ink round the craters close by. If moonView's shader changes too much for this, the plain one is shown.
import * as THREE from 'three';
import { INFO_OUT, frame } from './glsl.js';
import { moon } from './palette.js';

const LAST = 'gl_FragColor = vec4(col, uFade);';
const PAINT = /* glsl */`
    float px = dist * 0.0012; vec3 an = abs(D); vec2 q = an.y > max(an.x, an.z) ? vP.xz : an.x > an.z ? vP.yz : vP.xy;
    float b1 = (texture2D(uBrush, q / 610.0).g - 0.5) * (1.0 - smoothstep(0.6, 3.0, px)), b2 = (texture2D(uBrush, q / 83.0).g - 0.5) * (1.0 - smoothstep(0.4, 2.5, px)), b3 = (texture2D(uBrush, q.yx / 15.0).r - 0.5) * (1.0 - smoothstep(0.12, 1.1, px));
    float b = b1 * 0.45 + b2 * 0.26 + b3 * 0.22, L = lit * (1.0 + b * 0.24), al = clamp((tone - 0.36) / 0.32 + b * 0.30, 0.0, 1.0);
    vec3 gd = mix(uMoonLow, uMoonHigh, al), sh = mix(uMoonDeep, uMoonShade, day * (0.62 + 0.38 * dot(N, D))) * (0.86 + 0.28 * al) * (1.0 + 0.28 * b) + vec3(0.07, 0.12, 0.21) * shine;
    vec3 o = mix(sh, gd * (0.90 + 0.16 * smoothstep(0.30, 0.80, L)), smoothstep(0.08, 0.34, L)); o = mix(o, uMoonSun * (0.88 + 0.12 * al), smoothstep(0.76, 0.92, L) * 0.82);
    o *= (1.0 + 0.16 * b) * mix(vec3(1.0), vec3(0.62, 0.27, 0.17), shadow);
    gl_FragColor = vec4(o, uFade); gInfo = vec4(normalize(N * uToMoon).xy * 0.5 + 0.5, 0.84 * (1.0 - smoothstep(70.0, 520.0, dist)), uFade);`;

export function moonMaterial(mat) {
  if (!mat.fragmentShader.includes(LAST)) { console.warn('the Moon stays unpainted: moonView.js has changed'); return null; }
  const m = mat.clone(); m.uniforms = { ...mat.uniforms, ...moon, uBrush: frame.uBrush };   // the same objects, so it moves with the original
  m.fragmentShader = INFO_OUT + 'uniform sampler2D uBrush; uniform vec3 uMoonLow, uMoonHigh, uMoonSun, uMoonShade, uMoonDeep;\n' + mat.fragmentShader.replace(LAST, PAINT).replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
  return m;
}
