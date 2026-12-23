// The red rock of the canyon country (sim/canyon.js), shared by the classic ground shader (mountains.js) and the painted one
// (anime/ground.js). rockLook tells it by its third number, a snow line of 1000 m.
//   canyonAtZ(z): how much a place belongs to it.
//   canyonRock(h, w, px): the stone's colour at height h (m) at the place w (m), px: metres per pixel. The layers lie level and at the same
//   heights everywhere, as the walls' ledges do: dark old rock by the river, brown shale, red limestone, brick red beds, a pale cliff on top.
export const canyonGlsl = (hash, noise) => /* glsl */`
  float canyonAtZ(float z) { return smoothstep(250.0, 600.0, z); }
  vec3 canyonRock(float h, vec3 w, float px) {
    float n1 = ${noise}(w * 0.019 + 7.0), n2 = ${noise}(w * 0.12 + 4.0), y = h + (n1 - 0.5) * 3.4 + (n2 - 0.5) * 0.9, e = 0.35 + px * 0.5, near = 1.0 - smoothstep(1.2, 4.5, px);
    vec3 c = mix(vec3(0.150, 0.092, 0.076), vec3(0.335, 0.172, 0.098), smoothstep(10.5 - e, 11.5 + e, y));
    c = mix(c, vec3(0.500, 0.128, 0.056), smoothstep(16.6 - e, 17.2 + e, y));
    c = mix(c, vec3(0.375, 0.075, 0.036), smoothstep(29.0 - e, 29.6 + e, y));
    c = mix(c, vec3(0.730, 0.520, 0.300), smoothstep(40.6 - e, 41.2 + e, y));
    // Beds: each a little lighter or darker than the next, some pale, with a dark line under every ledge.
    float b = y / 1.55, i = floor(b), f = b - i, r1 = ${hash}(vec3(i, 3.1, 8.7)), r2 = ${hash}(vec3(i, 9.4, 1.3));
    float B = y / 5.2, I = floor(B), R1 = ${hash}(vec3(I, 5.5, 2.2));
    c *= mix(1.0, 0.72 + 0.52 * r1, near * 0.85) * mix(1.0, 0.86 + 0.3 * R1, 0.8);
    c = mix(c, vec3(0.80, 0.52, 0.32), 0.55 * near * step(0.80, r2) * smoothstep(0.0, 0.18, f) * (1.0 - smoothstep(0.62, 0.8, f)));
    c *= 1.0 - 0.42 * near * step(0.42, r1) * (1.0 - smoothstep(0.02, 0.16 + px * 0.2, f));
    // Dark streaks where water runs down the walls.
    float s = ${noise}(vec3(w.x, w.y, w.z) * 0.33 - normalize(w) * h * 0.30); c *= 1.0 - 0.26 * near * smoothstep(0.60, 0.74, s);
    return c;
  }`;
