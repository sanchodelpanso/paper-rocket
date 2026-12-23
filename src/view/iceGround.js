// Ice painted on the ground, shared by the classic ground shader (toy.js, mountains.js) and the painted one (anime/ground.js).
// rockLook tells what kind it is by its third number: −90 the ice sheets of Antarctica and Greenland, −120 the frozen sea.
//   iceSea(w, px): the frozen sea: plates of ice (rgb, a tint for white) with thin cracks, and leads of open water between the big ones.
//   iceFacet(w): the great ice as big flat planes, whatever the mesh under them: the slope (m per m, along the world's axes) of a surface made of
//     straight-edged pieces some 60 m wide with smaller ones on top (the flat pieces of a simplex grid between random heights).
//   iceSheet(w, h, sl, px): an ice sheet: crevasses across its slopes, blue ice laid bare by the wind, layers in its cliffs.
// w: world position (m), h: height (m), sl: 1 − cos of the slope, px: metres per pixel. hash, noise: the shader's own functions.
export const iceGlsl = (hash, noise) => /* glsl */`
  vec3 icePlates(vec3 q) {   // x: how far from the crack around this plate (in plates), y, z: its random numbers
    vec3 ip = floor(q), fp = q - ip, id = vec3(0.0); float F1 = 9.0, F2 = 9.0;
    for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec3 o = vec3(float(i), float(j), float(k)), hh = vec3(${hash}(ip + o), ${hash}(ip + o + 31.0), ${hash}(ip + o + 67.0)), r = o + 0.15 + 0.7 * hh - fp; float a = dot(r, r);
      if (a < F1) { F2 = F1; F1 = a; id = ip + o; } else if (a < F2) F2 = a;
    }
    return vec3(sqrt(F2) - sqrt(F1), ${hash}(id + 7.7), ${hash}(id * 1.7 + 3.1));
  }
  vec3 iceTri(vec3 p) {
    vec3 i = floor(p + dot(p, vec3(1.0 / 3.0))), x = p - i + dot(i, vec3(1.0 / 6.0)), g = step(x.yzx, x), l = 1.0 - g, i1 = min(g, l.zxy), i2 = max(g, l.zxy);
    vec3 a = i1 - 1.0 / 6.0, b = i2 - 1.0 / 3.0, c = vec3(0.5), bc = cross(b, c); float h0 = ${hash}(i);
    return (bc * (${hash}(i + i1) - h0) + cross(c, a) * (${hash}(i + i2) - h0) + cross(a, b) * (${hash}(i + 1.0) - h0)) / dot(a, bc);
  }
  vec3 iceFacet(vec3 w) { return iceTri(w / 64.0) * (9.0 / 64.0) + iceTri(vec3(w.y * 0.8 - w.z * 0.6, w.x, w.y * 0.6 + w.z * 0.8) / 27.0 + 7.3).yxz * (1.6 / 27.0); }
  vec4 iceSea(vec3 w, float px) {
    float near = 1.0 - smoothstep(2.0, 9.0, px), far = 1.0 - smoothstep(9.0, 40.0, px); vec3 bend = (vec3(${noise}(w * 0.05), ${noise}(w * 0.05 + 19.0), ${noise}(w * 0.05 + 43.0)) - 0.5) * 9.0;
    vec3 big = icePlates((w + bend * 1.6) / 118.0), small = icePlates((w + bend * 0.5) / 31.0);
    float open = smoothstep(0.52, 0.66, ${noise}(w * 0.0065 + 5.0) * 0.7 + ${noise}(w * 0.021) * 0.3);                   // where the plates have drifted apart
    float lead = (1.0 - smoothstep(0.018 + 0.05 * open, 0.026 + 0.05 * open + 0.006 * px, big.x)) * smoothstep(0.02, 0.2, open) * far;
    float rim = (1.0 - smoothstep(0.05 + 0.05 * open, 0.12 + 0.05 * open, big.x)) * smoothstep(0.02, 0.2, open) * far;
    float crack = (1.0 - smoothstep(0.02, 0.045 + 0.02 * px, small.x)) * near * step(0.3, small.z);
    vec3 c = vec3(1.0) * (0.965 + 0.05 * small.y * near + 0.03 * big.y * far);
    c = mix(c, vec3(0.80, 0.90, 0.955), 0.55 * smoothstep(0.55, 0.9, big.z) * far + 0.35 * smoothstep(0.4, 0.62, ${noise}(w * 0.03 + 3.0) * 0.6 + ${noise}(w * 0.11) * 0.4) * near);
    c = mix(c, vec3(0.62, 0.83, 0.92), max(crack * 0.8, rim * 0.6));
    return vec4(c, lead);
  }
  vec3 iceSheet(vec3 w, float h, float sl, float px) {
    float near = 1.0 - smoothstep(1.2, 5.0, px), mid = 1.0 - smoothstep(4.0, 18.0, px), n1 = ${noise}(w * 0.012 + 3.0), n2 = ${noise}(w * 0.047 + 9.0), n3 = ${noise}(w * 0.17);
    float g = length(vec2(dFdx(h), dFdy(h))) / max(px, 1e-3);                                                             // its slope, m per m
    vec3 c = mix(vec3(1.0), vec3(0.83, 0.92, 0.975), 0.8 * smoothstep(0.52, 0.72, n1 * 0.6 + n2 * 0.4) * mid);             // blue ice, swept clean of snow
    // Crevasses lie across the slope, along its level lines: short dark blue slits in fields.
    float k = h * 0.55 + n2 * 2.2 + n3 * 0.5, f = abs(fract(k) - 0.5) / 0.55, slit = 1.0 - smoothstep(0.35 * g + 0.02, 0.75 * g + 0.04, f);
    slit *= smoothstep(0.035, 0.08, g) * (1.0 - smoothstep(0.4, 0.7, g)) * smoothstep(0.5, 0.58, ${noise}(w * 0.019 + 31.0)) * smoothstep(0.36, 0.5, ${noise}(w * 0.09 + 7.0)) * near;
    c = mix(c, vec3(0.42, 0.68, 0.82), slit * 0.85);
    // Cliffs: glassy blue, in level layers.
    float cliff = smoothstep(0.10, 0.26, sl) * mid, lay = ${noise}(vec3(h * 0.9 + n2 * 1.6, 3.0, 7.0)) * 0.6 + ${noise}(vec3(h * 2.3 + n3, 9.0, 1.0)) * 0.4;
    return mix(c, mix(vec3(0.60, 0.82, 0.90), vec3(0.86, 0.95, 0.98), smoothstep(0.35, 0.65, lay)), cliff * 0.85);
  }`;
// Rock out of the ice: over 0 where snow lies on it, under 0 where the stone is bare. rel: how high the place stands over the ice (m),
// n: soft noise −0.5..0.5, crest: + on an edge, − in a gully.
export const ICE_SNOW = 'float iceSnow(float sl, float rel, float n, float crest) { return (0.355 - sl) * 66.0 - 0.04 * rel + n * 46.0 - crest * 21.0 + 44.0 * (1.0 - smoothstep(1.5, 6.0, rel)); }';
