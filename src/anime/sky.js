// The painted sky: washes of blue with visible brushwork, wisps of high cloud, a plain round sun with a soft halo, stars, the
// Moon in its real place and phase, and from high up the bright rim of air around the Earth. It is drawn in the scene, behind
// everything, so smoke and glass blend over it. It reads the Sun and Moon the classic sky works out (skySpace.js).
import * as THREE from 'three';
import { PAINT, INFO_OUT, paintUniforms } from './glsl.js';

const VERT = 'varying vec2 vS; void main() { vS = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }';
const FRAG = /* glsl */`${INFO_OUT}
  varying vec2 vS;
  #include <common>
  ${PAINT}
  uniform mat4 uInvProj, uCamWorld; uniform float uDip, uSunR, uMoonR, uMoonMapOn, uUp, uSunHid; uniform vec3 uMoonPos; uniform mat3 uMoonFrame, uStarRot; uniform sampler2D uMoonMap;

  // One star per cell of a grid laid over the sky; pw: the width of a pixel. Stars that would cross their cell's wall are left out.
  float star(vec3 d, float size, float keep, float pw) {
    vec3 q = d * size, ip = floor(q); float s = 0.0;
    vec3 o = vec3(aHash(ip), aHash(ip + 19.0), aHash(ip + 47.0)) * 0.7 + 0.15, t = ip + o; float k = aHash(ip + 83.0);
    if (k < keep) return 0.0; vec3 at = normalize(t) * size; float big = (k - keep) / (1.0 - keep); big *= big; float rad = 0.030 + 0.050 * big, w = pw * size;
    vec3 room = min(at - ip, ip + 1.0 - at); if (min(room.x, min(room.y, room.z)) < rad + w * 2.0) return 0.0;
    s = (1.0 - smoothstep(rad * 0.5, rad + w, length(at - q))) * (0.45 + 0.55 * big);
    return s * (0.75 + 0.25 * sin(uTime * (1.0 + 3.0 * o.x) + o.y * 40.0));
  }

  void main() {
    vec4 v = uInvProj * vec4(vS, 1.0, 1.0); vec3 d = normalize(mat3(uCamWorld) * (v.xyz / v.w)), up = normalize(uCam);
    float e = dot(up, uSun), el = asin(clamp(dot(d, up), -1.0, 1.0)) + uDip, high = smoothstep(380.0, 1650.0, uCamAlt + uUp); vec3 H = hours(e);
    float s = clamp(el / mix(1.5708 + uDip * 0.3, 0.9, high), 0.0, 1.0);
    vec3 a0 = normalize(cross(up, vec3(0.13, 0.05, 0.99))), a1 = cross(up, a0);
    // Brushwork: broad level strokes that bend the wash a little.
    vec2 az = vec2(atan(dot(d, a1), dot(d, a0)) * 0.95493, el * 1.6);
    float br = texture(uBrush, az * vec2(0.34, 0.62)).g - 0.5, br2 = texture(uBrush, az * vec2(0.8, 1.4) + 0.4).r - 0.5; br *= 1.0 - 0.75 * high; br2 *= 1.0 - 0.6 * high;
    vec3 c = skyTone(d, clamp(s + (br * 0.075 + br2 * 0.03) * smoothstep(0.02, 0.2, s), 0.0, 1.0)); c *= 1.0 + br * 0.055 + br2 * 0.025;

    // High up the wash deepens into space, and the air is left as a rim around the Earth.
    float night = 1.0 - H.z;
    if (high > 0.0) {
      vec3 sp = mix(vec3(0.0065, 0.013, 0.050), vec3(0.016, 0.030, 0.095), smoothstep(0.35, 0.75, aFbm(uStarRot * d * 2.3) + br * 0.3));
      float t = max(-dot(uCam, d), 0.0); vec3 p = uCam + d * t; float hh = max(length(p) - RP, 0.0), lim = dot(normalize(p), uSun), lk = smoothstep(-0.22, 0.12, lim);
      vec3 rimC = mix(mix(vec3(0.95, 0.42, 0.22), vec3(0.10, 0.36, 0.78), smoothstep(40.0, 420.0, hh)), mix(vec3(0.66, 0.88, 0.95), vec3(0.09, 0.40, 0.82), smoothstep(20.0, 520.0, hh)), smoothstep(0.0, 0.25, lim));
      float rim = exp(-hh / 330.0) * lk; sp = mix(sp, rimC, clamp(rim * 1.05, 0.0, 1.0));
      c = mix(c, sp, high);
    }
    float dark = max(night * (1.0 - high), high) * (1.0 - 0.0 * H.x); dark = max(dark, smoothstep(0.7, 1.0, uEclipse));
    if (dark > 0.0) {
      vec3 sd = uStarRot * d; float pw = 0.7 * length(fwidth(d)), k = star(sd, 34.0, 0.80, pw) + star(sd.yzx, 74.0, 0.82, pw) * 0.55 + star(sd.zxy, 15.0, 0.80, pw) * 1.1;
      float milk = smoothstep(0.32, 0.0, abs(dot(sd, normalize(vec3(0.4, 0.75, 0.5))))) * smoothstep(0.35, 0.75, aFbm(sd * 5.0 + 3.0));
      float vis = dark * smoothstep(0.02, 0.22, s) * (1.0 - 0.6 * high * (1.0 - s));
      c += vec3(0.95, 0.96, 0.85) * k * vis * 0.9 + vec3(0.10, 0.13, 0.24) * milk * vis * 0.6;
    }

    // High wisps, combed by the wind: long soft fibres that hang together in a few patches.
    float wisp = 0.0;
    if (el > 0.03 && high < 1.0) {
      vec2 q = vec2(dot(d, a0), dot(d, a1)) / (sin(el) + 0.22); q = mat2(0.86, -0.5, 0.5, 0.86) * q + vec2(uTime * 0.0012, 0.0);
      float m = aNoise(vec3(q * 0.9, 2.0)) * 0.6 + aNoise(vec3(q * 2.3, 5.0)) * 0.4; vec2 w = q + 0.22 * vec2(aNoise(vec3(q * 1.7, 9.0)), aNoise(vec3(q * 1.7, 14.0)));
      float f = aFbm(vec3(w.x * 1.8, w.y * 11.0, 3.0)) * 0.6 + aFbm(vec3(w.x * 4.5, w.y * 34.0, 8.0)) * 0.4;
      wisp = smoothstep(0.50, 0.74, m) * smoothstep(0.34, 0.78, f + (m - 0.60) * 0.7) * smoothstep(0.10, 0.30, s) * (1.0 - 0.6 * smoothstep(0.6, 1.0, s)) * (1.0 - high);
      vec3 key, shade; dayLight(e, key, shade); c = mix(c, vec3(0.96, 0.95, 0.90) * mix(shade, key, 0.92), wisp * 0.60);
    }

    // The sun.
    float cs = dot(d, uSun), ang = acos(clamp(cs, -1.0, 1.0)), w = fwidth(ang) + 1e-4, day = smoothstep(-0.12, 0.05, e);
    vec3 sunC = mix(mix(vec3(1.0, 0.42, 0.20), vec3(1.0, 0.80, 0.45), H.y), vec3(1.0, 0.98, 0.88), H.x); sunC = mix(sunC, vec3(1.0, 0.98, 0.90), high); day = max(day, high);
    float cover = 1.0 - 0.97 * uSunHid;
    c = mix(c, sunC, day * cover * (0.50 * exp(-ang * 7.0) + 0.24 * exp(-ang * 2.6) * (1.0 - 0.75 * high)));
    c = mix(c, sunC, day * cover * 0.30 * (1.0 - smoothstep(uSunR * 2.45, uSunR * 2.6, ang + br2 * 0.012)));
    c = mix(c, sunC * 1.04, day * smoothstep(uSunR + w, uSunR - w, ang));

    // The Moon, in its place: phases, seas, dim by day, copper in the Earth's shadow.
    vec3 mo = uMoonPos - uCam; float mb = dot(mo, d), mq = dot(mo, mo) - mb * mb;
    if (mb > 0.0 && mq < uMoonR * uMoonR * 1.02) {
      float rr = sqrt(mq) / uMoonR, aw = fwidth(rr), disc = smoothstep(1.0, 1.0 - 2.0 * aw, rr); vec3 n = normalize(d * (mb - sqrt(max(uMoonR * uMoonR - mq, 0.0))) - mo), ln = uMoonFrame * n;
      float alb = mix(0.35 + 0.65 * smoothstep(0.40, 0.58, aFbm(ln * 2.6 + 4.0)), texture(uMoonMap, vec2(atan(-ln.z, ln.x) / 6.28319 + 0.5, asin(clamp(ln.y, -1.0, 1.0)) / 3.14159 + 0.5)).g * 1.35, uMoonMapOn);
      vec3 mc = mix(vec3(0.62, 0.60, 0.55), vec3(0.97, 0.93, 0.80), smoothstep(0.25, 0.75, alb)) * (0.96 + br * 0.15);
      float ax = -dot(uMoonPos, uSun), perp = length(uMoonPos + uSun * ax), red = ax > 0.0 ? 1.0 - smoothstep(RP * 0.72, RP * 1.05, perp) : 0.0; mc = mix(mc, vec3(0.62, 0.24, 0.13), red);
      float lit = smoothstep(-0.02, 0.10, dot(n, uSun)), bright = max(1.0 - 0.55 * H.z, high);
      vec3 dk = c * 0.94 + vec3(0.012, 0.016, 0.028) * (1.0 - H.x); dk = mix(dk, vec3(0.012, 0.016, 0.034), max(high, uEclipse));
      c = mix(c, mix(dk, mix(c, mc, bright), lit), disc);
    }
    if (uSunHid > 0.9) c += vec3(0.85, 0.88, 0.95) * smoothstep(0.97, 1.0, uSunHid) * (0.65 * exp(-max(ang - uSunR, 0.0) * 32.0) + 0.2 * exp(-ang * 9.0)) * smoothstep(uSunR * 0.98, uSunR * 1.04, ang);
    gl_FragColor = vec4(c, 1.0); gInfo = vec4(0.5, 0.5, 0.0, 0.0);
  }`;

export class PaintedSky {
  constructor(sky) {
    const s = this.src = sky.compMat.uniforms;
    this.u = { ...paintUniforms, uUp: { value: 0 }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uDip: { value: 0 },
      uSunR: s.u_sunAngR, uMoonR: s.u_moonRadius, uMoonPos: s.u_moonPos, uMoonFrame: s.u_moonFrame, uStarRot: s.u_starRot, uMoonMap: s.u_moonMap, uMoonMapOn: s.u_moonMapOn };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, depthWrite: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 900;   // last of the solid things: only where nothing else was drawn
  }
  // Metres by which the sky (and only the sky) thinks it is higher: scenes a kilometre up can have deep space and still a lot of the Earth in the picture. Set it back to 0.
  set up(m) { this.u.uUp.value = m; }
  update(camera, dip) { this.u.uInvProj.value.copy(camera.projectionMatrixInverse); this.u.uCamWorld.value.copy(camera.matrixWorld); this.u.uDip.value = dip; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
