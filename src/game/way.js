// The way from the plane to its next goal, as it can really be flown: a plane on paper that turns no tighter than the real one, flown ahead for a few hundred metres.
// One way for everybody: the arrows in the sky (view/skyPath.js), easy flying (easy.js) and its test pilot follow the same one, so what is shown can be flown.
// A goal is a gate { c: unit direction, n: the way through it, alt, r, line: how much to line up in front of it (1) } or a runway { lane: true, at: where to touch down, way: along it, top, half, room: how much of it lies behind `at` }.
// air: true on a runway makes it a line in the air (nobody lands there: usa.js). A third kind is a road through the sky { path: x → [unit direction, height], pos: P → how far along it she is (m), end: its length } (atl.js).
// The jet flies four times as fast: it looks up to 3.4 times as far ahead, in steps as much longer (`K`, less when she is slow), and its circles are wider. cruise on a runway: how high to stay until it is time to come down (`dive`: how steeply, metres for every metre).
import { R, WATER, clamp, heightDir } from '../sim/planet.js';
import { ahead, cross, dot, list, metres, toward, unit } from './onSphere.js';

export const LANE = { join: 760, slope: 0.075, look: 150 };   // a landing: where the way meets the line (m before the runway), how steeply it comes down, how far ahead it looks
const turnOf = (V, jet) => jet ? clamp(V * V / (9.81 * Math.tan((V <= 86 ? 46 : 50) * Math.PI / 180)), 330, 3100) : clamp(V * V / (9.81 * Math.tan(36 * Math.PI / 180)), 130, 460);   // metres: the circle a plane flies at 36° of bank (the jet's: at 50°, on the way to a runway at 46°; easy flying leans up to 40° and 58°, so there is always something left)

export const level = (v, u) => { const k = dot(v, u); return unit([v[0] - u[0] * k, v[1] - u[1] * k, v[2] - u[2] * k]); };
export const courseOf = P => level(list(P.speed > 8 ? P.v : P.fwd), list(P.up));
const angle = (f, to, u) => Math.atan2(dot(cross(f, to), u), dot(f, to));   // from f to `to`, + = to the left
const before = (u, c, n) => -Math.asin(clamp(dot(u, level(n, c)), -1, 1)) * R;   // metres in front of a gate's plane

// a: metres before the touch-down point · w: metres to the right of the line.
export function onLane(u, g) { const right = g.right ||= cross(g.way, g.at); return { a: before(u, g.at, g.way), w: Math.asin(clamp(dot(u, right), -1, 1)) * R }; }
const lanePoint = (g, a) => ahead(g.at, g.way, -a);
// On the last stretch: before the runway, near its line, and flying along it.
export function lined(u, f, g, wide = 1) {
  const { a, w } = onLane(u, g), J = g.join || LANE.join; if (dot(u, g.at) <= 0.9 || a <= -g.room) return false;
  if (g.air) return a < J * 1.7 && Math.abs(w) < (g.half + 12 + Math.max(a, 0) * 0.32) * wide && dot(f, g.way) > 0.8;   // a line in the air: from farther out, too, she slides onto it, or a few metres beside it would mean a whole circle
  return a < J * 1.3 && Math.abs(w) < (g.half + 12 + Math.max(a, 0) * (g.jet ? 0.12 : 0.27)) * wide && dot(f, g.way) > (g.jet ? 0.87 : clamp(0.62 - (a - 350) / 1100, 0.4, 0.62));   // a racer with room ahead may still turn onto the line from far across
}

// The shortest way from (x, y, heading h) to (0, 0, heading 0) for something that turns no tighter than r: a turn, a straight, a turn (Dubins 1957). x along the runway, y to its left, + = to the left.
const TAU = Math.PI * 2, round = a => { a = ((a % TAU) + TAU) % TAU; return a > TAU - 0.01 ? 0 : a; };
function bow(x, y, h, r, kind) {
  const [p, q] = kind, c1 = [x - p * r * Math.sin(h), y + p * r * Math.cos(h)], c2 = [0, q * r], dx = c2[0] - c1[0], dy = c2[1] - c1[1], D = Math.hypot(dx, dy); let to = Math.atan2(dy, dx), s = D;
  if (p !== q) { if (D < 2 * r) return null; to += p * Math.asin(2 * r / D); s = Math.sqrt(D * D - 4 * r * r); }
  const a = round(p * (to - h)), b = round(-q * to); return { p, q, a, b, s, r, len: (a + b) * r + s };
}
const KINDS = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
// Round to the runway: where the way meets its line (nearer when there is little room), and which way round. The choice is kept until another one is clearly shorter, or the arrows would jump from side to side.
// She may turn tighter, too, where that saves her a whole circle (each tenth of the radius counts like 250 m of way), and a way too short to come down from where she is counts as longer.
// Not under 0.78: that is what she can really fly at 58° of bank. To a place in the air she may come onto the line late rather than fly a circle first (LATE), and a jet onto the line of a runway, too (JETS): children lean a second late.
const TIGHT = [1, 0.88, 0.78], NEAR = [1, 0.78, 0.6], JETS = [1, 0.78, 0.6, 0.45], LATE = [1, 0.78, 0.55, 0.32];
function roundTo(u, f, g, r, join, alt, jet) {
  const { a, w } = onLane(u, g), h = Math.atan2(-dot(f, g.right), dot(f, g.way)); let best = null, kept = null;
  for (const [n, m] of (g.air ? LATE : jet ? JETS : NEAR).entries()) for (const q of TIGHT) KINDS.forEach((k, i) => {
    const j = join * m; if (!g.air && jet && j < 560) return; const B = bow(j - a, -w, h, r * q, k); if (!B) return; B.id = i + 4 * n + 16 * TIGHT.indexOf(q); B.j = j; B.all = B.len + j;
    B.cost = B.all + (1 - q) * (jet ? 2500 : 1100) + (g.air || m < 0.7 ? (1 - m) * 900 : 0) + (jet && !g.air ? 2 * Math.max(0, (alt - g.top - j * (g.slope || LANE.slope)) / 0.15 - B.len) : 0); if (!best || B.cost < best.cost) best = B; if (B.id === g.pick) kept = B;
  });
  if (kept && kept.cost < best.cost + (jet ? 400 : 160)) best = kept; g.pick = best.id; return best;
}

// → { pts: [{ u, f, alt, d }] every `step` metres, total: metres left to the goal along the way, aim: degrees to turn now until she can fly straight on (+ = left), err: how far to the left the way lies after 60 m, bend: after 180 m, far: at the end of the arrows, rise: metres the goal lies above the plane, climb: how much the way itself rises until there, on: on the last stretch of a landing, want: how high she should be now }
export function wayTo(P, g) {
  const jet = !!P.cfg?.jet, K = jet ? clamp(P.speed / 48, 2.5, 3.4) : 1, reach = 460 * K, step = 10 * K, floor = jet ? 34 : 16;
  let u = list(P.up), f = courseOf(P), alt = P.alt, vz = clamp(P.vRad / Math.max(P.speed, 20), -0.25, 0.25), d = 0, end = false, aim = null, first = null; const x0 = g.path ? g.pos(P) : 0;
  const pts = [], u0 = u, f0 = f, rad = g.rad || turnOf(clamp(P.speed, jet && g.lane ? 80 : 40, jet && g.lane ? 86 : 400), jet),   // on the way to a runway a jet slows down in time (easy.js), so its curves there are those of 310 km/h
     turn = step / rad, on = !!g.lane && lined(u, f, g), slope = g.slope || LANE.slope, join = g.join || LANE.join, J = g.lane && !on ? lanePoint(g, join) : null, off = J ? metres(u, J) : 0, B = J && off < (jet ? 3000 : 2400) ? roundTo(u, f, g, rad, join, P.alt, jet) : null, high = J ? g.top + 1.6 + (B ? B.j : join) * slope : g.alt;
  // How high the way lies x metres before the line of the runway: up there as long as possible, then down in good time.
  // Who is already below that waits at her height until it comes down to meet her, instead of climbing up to it.
  const down = x => { if (!J || !g.cruise) return high; const top = Math.max(g.cruise, high), h = high + Math.max(0, x - 500) * (g.dive ?? (jet ? 0.14 : 0.11)); return h >= top ? top : Math.min(h, Math.max(P.alt, high)); };
  while (d < reach && !end) {
    let want = down(B ? B.len - d : off - d), k, low = -99; const was = u, side = cross(u, f);   // side: to the left
    if (B && d < B.len) { const x = d + step / 2; k = x < B.a * B.r ? B.p * step / B.r : x < B.a * B.r + B.s ? 0 : B.q * step / B.r; }
    else {
      let T;
      if (g.path) { const q = g.path(x0 + d + 130 * K); T = q[0]; want = g.path(x0 + d + 60 * K)[1]; if (x0 + d > g.end) end = true; }
      else if (J && !B) T = J;   // still far: straight for the place where the line of the runway begins
      else if (g.lane) { const { a, w } = onLane(u, g); const look = LANE.look * (g.jet ? 1.8 : 1); T = lanePoint(g, a - clamp(look - Math.abs(w) * 0.3, 60, look)); want = Math.min(g.top + 1.6 + Math.max(0.3, Math.min(a, join) * slope), Math.max(P.alt, g.top + 24)); if (a < step) end = true; }   // from below, level until the slope comes down to meet her
      else { const b = before(u, g.c, g.n), n = level(g.n, g.c), lead = b > 0 ? clamp(b * 0.55 * (g.line ?? 1), 0, 190 * K) : 0; T = lead > 1 ? ahead(g.c, n, -lead) : b > 0 ? g.c : ahead(g.c, n, 30 * K); }
      let e = angle(f, toward(u, T), u);   // what lies inside the circle is never reached by turning toward it: then the gate is taken without lining up first
      if (g.c && Math.abs(e) > 0.35 && metres(ahead(u, side.map(v => v * Math.sign(e)), rad), T) < rad * 0.96) { e = angle(f, toward(u, g.c), u); if (Math.abs(e) > 0.35 && metres(ahead(u, side.map(v => v * Math.sign(e)), rad * 0.8), g.c) < rad * 0.77) e = 0; }   // and when the gate itself lies in there, straight on until there is room to turn back: turning on, she would circle round it for ever
      k = clamp(e, -turn, turn); aim ??= e;
    }
    aim ??= B.a * B.r > step || !B.s ? B.p * B.a : B.p * B.a + (B.s < 2 * step ? B.q * B.b : 0);   // how far she has to turn now, before she flies straight on
    f = unit([0, 1, 2].map(i => f[i] * Math.cos(k) + side[i] * Math.sin(k))); u = ahead(u, f, step); f = level(f, u); d += step;
    const free = !g.lane || g.air || J && !B || B && d < B.len, ground = Math.max(WATER, heightDir(u[0], u[1], u[2])); if (free) low = ground + (g.low ?? floor);
    first ??= Math.max(want, low); vz += clamp(clamp((Math.max(want, low) - alt) / (90 * K), -0.2, 0.2) - vz, -0.035 * K, 0.035 * K); alt = Math.max(alt + vz * step, free ? ground + Math.min(7, g.low ?? 7) : -99);
    pts.push({ u, f, alt, d });
    if (g.c && before(was, g.c, g.n) >= 0 && before(u, g.c, g.n) < 0 && metres(u, g.c) < 40 * K) end = true;
  }
  const at = i => pts[Math.min(pts.length - 1, i)], far = at(17), left = end ? 0 : g.path ? Math.max(0, g.end - x0 - d) : !g.lane ? metres(u, g.c) : J && !B ? metres(u, J) + join : B && d < B.len ? B.all - d : Math.max(0, onLane(u, g).a);
  return { pts, total: d + left, aim: aim * 57.3, far: angle(f0, toward(u0, pts.at(-1).u), u0) * 57.3, err: angle(f0, toward(u0, at(5).u), u0) * 57.3, bend: angle(f0, toward(u0, far.u), u0) * 57.3, rise: (g.c ? g.alt : far.alt) - P.alt, climb: far.alt - P.alt, on, want: first ?? P.alt, step };
}
