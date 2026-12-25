// Asia's countryside: farms that differ from land to land (thatched farmhouses and cherry trees in Japan, houses round a yard and bamboo in China, houses on stilts among
// palms, painted ones under banyans in India, log houses in Siberia, mud houses with date palms in the dry lands), yurts on the steppe, white houses on the high plain of
// Tibet, and landmarks close to where the real ones stand: temples, castles, the Taj Mahal, Angkor, the Potala, Petra, and the Great Wall over its hills.
// Set with the same tools as the farms of the other continents (farmsteads.js). Scenery only.
import * as THREE from '../../vendor/three/three.core.js';
import { R, WATER, dirOfGeo, geoOfDir, heightDir, inlandDir, rockAround } from '../sim/planet.js';
import { tileOfDir } from '../sim/tiles.js';
import { blockedAt } from '../sim/settlements.js';
import { inPlace } from '../sim/places.js';
import { FARMS_AS, highPlain, inJapan, plantsAsia, riceSteps } from '../sim/asia.js';
import { YARD, addYard } from '../sim/yards.js';
import { rng } from '../sim/dice.js';

const DEG = 180 / Math.PI / R, CELL = 132;
const farmKind = (la, lo) => (inJapan(la, lo) ? 'japan' : plantsAsia(la, lo) === 'taiga' || (la > 49 && lo < 100) ? 'north' : lo < 72.8 || (la > 36 && lo < 77) ? 'dry' : lo < 92.2 && la < 34 ? 'india' : la > 24.2 || (lo > 105.5 && la > 21.4) ? 'china' : 'south');

// kind, lat, lon, size, how far it may be moved (m), how high it likes to stand (1 = on the best hill, 0 = on level ground), extras round it.
const LANDMARKS = [
  ['taj_mahal', 27.1, 78.2, 1, 150, 0], ['angkor', 13.45, 103.75, 1.05, 150, 0], ['potala', 29.7, 91.0, 0.95, 170, 0.5], ['petra', 30.3, 35.7, 0.8, 220, 0], ['petra', 26.9, 38.1, 0.7, 220, 0],
  ['jp_castle', 34.95, 134.6, 1, 120, 0.7], ['jp_castle', 36.3, 137.95, 0.85, 110, 0.4], ['jp_castle', 32.7, 130.9, 0.95, 120, 0.7], ['jp_castle', 40.6, 140.6, 0.85, 120, 0.7], ['jp_castle', 35.4, 133.2, 0.8, 110, 0.7], ['jp_castle', 34.7, 137.6, 0.85, 110, 0.7],
  ['stupa_gold', 16.9, 96.3, 1.25, 130, 0.6], ['stupa_gold', 18.8, 98.9, 0.85, 130, 0.8], ['stupa_gold', 17.95, 102.75, 0.9, 120, 0], ['stupa_gold', 21.9, 96.2, 0.9, 120, 0.6], ['stupa_gold', 14.4, 100.7, 0.95, 120, 0], ['stupa_gold', 7.9, 98.4, 0.6, 120, 0.6],
  ['stupa_white', 27.75, 85.35, 1.05, 150, 0.3], ['stupa_white', 23.5, 77.8, 0.8, 120, 0.7], ['stupa_white', 8.3, 80.5, 1.1, 120, 0], ['stupa_white', 28.9, 89.7, 0.8, 150, 0.5], ['stupa_white', 25.2, 85.1, 0.75, 120, 0], ['stupa_white', 47.2, 102.9, 0.7, 120, 0],
  ['temple_in', 9.9, 78.2, 1.1, 130, 0], ['temple_in', 10.9, 79.3, 0.95, 120, 0], ['temple_in', 12.6, 79.7, 0.9, 120, 0], ['temple_in', 15.4, 76.6, 0.85, 130, 0], ['temple_in', 19.9, 85.6, 0.95, 120, 0], ['temple_in', 14, 75, 0.8, 130, 0],
  ['angkor', -7.55, 110.45, 0.55, 130, 0.4], ['angkor', -8.0, 111.9, 0.42, 130, 0], ['angkor', 14.9, 102.6, 0.45, 120, 0.3],
  ['city_ea_pagoda', 34.4, 109.1, 1.1, 120, 0], ['city_ea_pagoda', 30.3, 120.0, 0.95, 120, 0.7], ['city_ea_pagoda', 25.35, 110.2, 0.8, 120, 0.2], ['city_ea_pagoda', 38.9, 113.4, 0.9, 150, 0.4], ['city_ea_pagoda', 35.7, 129.2, 0.8, 110, 0.4], ['city_ea_pagoda', 34.8, 135.9, 0.85, 110, 0.4], ['city_ea_pagoda', 29.6, 103.2, 0.8, 140, 0.4],
  ['city_dm_mosque', 39.7, 66.9, 1.05, 130, 0], ['city_dm_mosque', 32.7, 51.6, 1.05, 130, 0], ['city_dm_mosque', 41.4, 60.4, 0.9, 130, 0],
  ['torii', 35.5, 139.0, 0.9, 90, 0], ['torii', 36.9, 139.9, 0.8, 110, 0.3], ['torii', 33.9, 135.6, 0.8, 110, 0.3], ['torii', 43.0, 142.2, 0.7, 110, 0], ['torii', 35.1, 135.5, 0.8, 110, 0.4],
];
const TORII_SEA = [[34.25, 132.4], [35.0, 136.0], [38.3, 141.3], [33.3, 129.6]];   // gates that stand in the water, near the shore
// The Great Wall: over the hills from the Yellow Sea to the desert.
const WALL = [[40.1, 119.5], [40.5, 118.3], [40.7, 117.2], [40.5, 116.2], [40.9, 115], [40.3, 113.4], [39.7, 112], [39.1, 110.6], [38, 109], [37.4, 107.2], [37.7, 105.6], [37.2, 104], [38.2, 102], [39.2, 100.2], [39.8, 98.6]];

export function addAsia({ kinds, lay, step, farmAt, free, fall, put, clears }) {
  const r = rng(8831), sites = [], cos = la => Math.cos(la * Math.PI / 180), h = d => heightDir(d.x, d.y, d.z), wet = d => inlandDir(d.x, d.y, d.z)?.d ?? 999, rock = (d, m, up) => rockAround([d.x, d.y, d.z], m, up);
  const roomy = (la, lo, m) => !inPlace(dirOfGeo(la, lo), la, lo, m) && free(la, lo, 1) && free(la, lo, m * 0.5) && free(la, lo, m);   // nothing of this in a place built by hand
  const spread = (boxes, cell, share, tries, ok, then) => {   // as in farmsEurope.js: one try per cell
    const seen = new Set();
    for (const [a, b, c, e] of boxes) for (let i = Math.floor(a / DEG / cell); i < b / DEG / cell; i++) {
      const w = cell * DEG / cos((i + 0.5) * cell * DEG);
      for (let j = Math.floor(c / w); j < e / w; j++) {
        const id = i * 10000 + j; if (seen.has(id)) continue; seen.add(id); if (r() > share) continue;
        for (let k = 0; k < tries; k++) { const la = (i + 0.15 + 0.7 * r()) * cell * DEG, lo = (j + 0.15 + 0.7 * r()) * w, d = step(la, lo, 0, 0); if (!ok(la, lo, d)) continue; const S = { la, lo, yaw: r() * 6.283, d }; then(S); sites.push(S); break; }
      }
    }
  };
  const line = (S, kind, n, x, z, dx, size, dz = 0) => { for (let k = 0; k < n; k++) put(S, kind, x + k * dx + r() * 1.5, z + k * dz + r() * 1.5, r() * 6.283, size * (0.85 + 0.3 * r()), 0.2); };
  // Something at an exact place, with nothing asked: gates in the sea, pieces of the wall.
  const set = (kind, d, H, yaw, size) => { lay(tileOfDir(d.x, d.y, d.z).id, kind, { d, h: H, scale: d.clone().set(size, size, size), yaw }); clears.add(d, 6 * size + 2); };

  // Landmarks first: the best spot near the real place wins.
  for (const [kind, a, b, size, reach, hill] of LANDMARKS) {
    const K = kinds[kind]; if (!K || inPlace(dirOfGeo(a, b), a, b)) continue; K.geo.boundingBox || K.geo.computeBoundingBox();
    const rad = Math.max(K.geo.boundingBox.max.x, K.geo.boundingBox.max.z) * size * (kind === 'petra' ? 0.62 : 1), drop = kind === 'potala' || kind === 'petra' ? 7.5 : 1.6 + rad * 0.09; let best = null;
    for (let k = 0; k < 340; k++) {
      const m = reach * Math.sqrt(k / 340), t = k * 2.39996, la = a + Math.sin(t) * m * DEG, lo = b + Math.cos(t) * m * DEG / cos(la), d = step(la, lo, 0, 0), H = h(d), v = hill * H - m / 14;
      if (H < WATER + 1.4 || H > 90 || wet(d) < rad + 5 || (best && v < best.v + 0.3) || !roomy(la, lo, rad + 3)) continue;
      const f = fall(la, lo, rad * 0.8, H); if (f > drop || rock(d, rad * 0.7)) continue; best = { la, lo, d, v: v - f * 0.8 };
    }
    if (!best) continue;
    // They look toward the lower, open side, so whoever flies by sees the front.
    let yaw = 0, low = Infinity; for (let q = 0; q < 8; q++) { const t = q * 0.785, p = step(best.la, best.lo, Math.cos(t) * (rad + 28), Math.sin(t) * (rad + 28)), H = h(p); if (H < low - 0.4) { low = H; yaw = t + Math.PI / 2; } }
    const S = { la: best.la, lo: best.lo, yaw, d: best.d }; addYard(S.d); put(S, kind, 0, 0, 0, size, kind === 'potala' ? 0 : 0.25); sites.push(S);
    const R1 = rad + 5; clears.add(S.d, rad + (rad > 11 ? 24 : 15));   // no wood may hide it
    if (kind === 'taj_mahal') for (const s of [-1, 1]) line(S, 'tree_cypress', 6, s * 7, R1 + 3, 0, 0.62, 5.2);                       // the long garden in front
    else if (kind === 'angkor') for (const s of [-1, 1]) line(S, 'tree_palm', 4, s * (R1 + 1), -10, 0, 1, 8);
    else if (kind === 'stupa_gold') for (let q = 0; q < 5; q++) put(S, 'tree_palm', Math.cos(q * 1.257 + 0.5) * R1, Math.sin(q * 1.257 + 0.5) * R1, r() * 6.283, 0.95, 0.2);
    else if (kind === 'temple_in') { put(S, 'temple_in', 0, -R1 - 10, 0, size * 0.62); line(S, 'tree_palm', 3, -R1 - 2, 6, 0, 1, -8); put(S, 'tree_banyan', R1 + 5, 0, 0, 0.9, 0.2); }
    else if (kind === 'jp_castle' || (kind === 'city_ea_pagoda' && lo_jp(b))) for (let q = 0; q < 6; q++) put(S, q % 3 ? 'tree_sakura' : 'tree_red_pine', Math.cos(q * 0.8 + 2.7) * (R1 + 4), Math.sin(q * 0.8 + 2.7) * (R1 + 4), r() * 6.283, 0.66, 0.2);   // the front stays open
    else if (kind === 'city_ea_pagoda') for (let q = 0; q < 6; q++) put(S, q % 2 ? 'tree_bamboo' : 'tree_red_pine', Math.cos(q * 1.047 + 0.4) * R1, Math.sin(q * 1.047 + 0.4) * R1, r() * 6.283, 0.85, 0.2);
    else if (kind === 'torii') { put(S, 'torii', 0, -9, 0, size * 0.72); put(S, 'torii', 0, -16, 0, size * 0.55); for (const s of [-1, 1]) line(S, 'tree_red_pine', 3, s * 8, 0, 0, 0.8, -7); }
    else if (kind === 'city_dm_mosque') for (const s of [-1, 1]) line(S, 'tree_cypress', 4, s * (R1 - 3), R1, 0, 0.75, 6);
  }

  // A field of golden stupas: Bagan.
  spread([[20.9, 21.5, 94.95, 95.75]], 22, 0.8, 5, (la, lo, d) => h(d) > WATER + 1.3 && wet(d) > 12 && roomy(la, lo, 8) && fall(la, lo, 6, h(d), 1.8) < 1.8 && !rock(d, 6), S => put(S, r() < 0.6 ? 'stupa_gold' : 'stupa_white', 0, 0, 0, 0.3 + 0.25 * r()));

  // The red gates in the sea.
  if (kinds.torii) for (const [a, b] of TORII_SEA) for (let k = 0; k < 400; k++) {
    const m = 230 * Math.sqrt(k / 400), t = k * 2.39996, la = a + Math.sin(t) * m * DEG, lo = b + Math.cos(t) * m * DEG / cos(la), d = step(la, lo, 0, 0), H = h(d); if (H > WATER - 0.7 || H < WATER - 2.6) continue;
    let near = 0; for (let q = 0; q < 8; q++) { const p = step(la, lo, Math.cos(q * 0.785) * 22, Math.sin(q * 0.785) * 22); near += h(p) > WATER + 0.4 ? 1 : 0; } if (near < 1 || near > 3) continue;
    set('torii', d, WATER + 0.2, t, 1.05); break;
  }

  // The Great Wall. Its line looks for the high ground beside it, then pieces of 8 m are set in steps, with a tower every 70 m or so.
  if (kinds.wall_cn && kinds.tower_cn) {
    const pts = [], M = Math.PI / 180 * R;
    for (let i = 1; i < WALL.length; i++) {
      const [a0, b0] = WALL[i - 1], [a1, b1] = WALL[i], n = Math.max(1, Math.round(Math.hypot((a1 - a0) * M, (b1 - b0) * M * cos(a0)) / 34));
      for (let k = i > 1 ? 1 : 0; k <= n; k++) {
        const la = a0 + (a1 - a0) * k / n, lo = b0 + (b1 - b0) * k / n, nx = -(a1 - a0), ny = (b1 - b0) * cos(la), L = Math.hypot(nx, ny); let best = null;
        for (let o = -30; o <= 30; o += 6) { const p = step(la, lo, nx / L * o, ny / L * o), H = h(p), v = Math.min(H, 60) - Math.abs(o) * 0.12 - (wet(p) < 8 ? 9 : 0); if (!best || v > best.v) best = { v, p }; }
        pts.push(best.p);
      }
    }
    for (let k = 0; k < 2; k++) for (let i = 1; i < pts.length - 1; i++) pts[i] = pts[i].clone().multiplyScalar(2).add(pts[i - 1]).add(pts[i + 1]).normalize();
    const L = 7.9 / R; let from = pts[0].clone(), i = 1, n = 0;
    while (i < pts.length) {
      while (i < pts.length && from.distanceTo(pts[i]) < L) i++; if (i >= pts.length) break;
      const to = from.clone().add(pts[i].clone().sub(from).setLength(L)).normalize(), mid = from.clone().add(to).normalize(), [la, lo] = geoOfDir(mid.x, mid.y, mid.z), H = h(mid);
      if (H > WATER + 0.8 && wet(mid) > 5 && free(la, lo, 1) && free(la, lo, 5) && !inPlace(mid, la, lo, 4)) {
        const S = { la, lo, yaw: 0, d: mid }, [l0, o0] = geoOfDir(from.x, from.y, from.z), [l1, o1] = geoOfDir(to.x, to.y, to.z), a = Math.atan2(l1 - l0, (o1 - o0) * cos(la)), k = yawOf(step, S, a), hs = [h(from), H, h(to)], lo3 = Math.min(...hs), hi3 = Math.max(...hs);
        if (n % 9 === 4) set('tower_cn', mid, lo3 - 0.3, k, 1); else set('wall_cn', mid, Math.max(lo3 - 0.4, hi3 - 4.4), k, 1);
        if (n % 6 === 0) sites.push(S);
      }
      n++; from = to;
    }
  }

  // Farms on the farm land.
  spread(FARMS_AS, CELL, 0.8, 6, (la, lo, d) => { if (!roomy(la, lo, YARD * 0.8)) return false; const [f, H] = farmAt(d); return f > 0.5 && H < 60 && !blockedAt([d.x, d.y, d.z], 12, YARD) && wet(d) > YARD * 0.8 + 4 && fall(la, lo, YARD * 0.8, H, 3.6) < 3.6; }, S => {
    const { la, lo } = S, kind = farmKind(la, lo), f = r() < 0.5 ? 1 : -1; addYard(S.d);
    if (kind === 'japan') {
      put(S, 'minka', -6 * f, 8, Math.PI, 0.95); put(S, 'minka', 9 * f, -7, -f * Math.PI / 2, 0.78); if (r() < 0.5) put(S, 'ea_home_b', -12 * f, -11, 0, 0.85);
      line(S, 'tree_sakura', 3, -19 * f, 20, 8 * f, 0.85); put(S, 'tree_red_pine', 17 * f, 9, 0, 1, 0.2); if (r() < 0.25) put(S, 'torii', 20 * f, -2, Math.PI / 2, 0.42); return;
    }
    if (kind === 'north') {
      put(S, 'izba', -7 * f, 9, Math.PI, 1.05); put(S, 'barn', 7 * f, -12, 0, 0.85); if (r() < 0.6) put(S, 'izba', -14 * f, -8, Math.PI / 2, 0.85);
      line(S, 'tree_birch', 4, -18 * f, 22, 8 * f, 0.9); line(S, 'hay', 3, 14 * f, 7, 3.8 * f, 0.85); return;
    }
    if (kind === 'dry') {
      put(S, 'dm_home_b', -5 * f, 8, Math.PI, 0.95); put(S, r() < 0.5 ? 'dm_home_d' : 'dm_home_a', 9 * f, -5, -f * Math.PI / 2, 0.85); if (la > 38) { line(S, 'tree_poplar', 5, -19 * f, 20, 6 * f, 0.9); return; }
      for (let q = 0; q < 7; q++) put(S, 'tree_palm', (-20 + q * 6) * f + r() * 2, (q % 2 ? 19 : 24) + r() * 2, r() * 6.283, 0.8 + 0.3 * r(), 0.2); return;
    }
    if (kind === 'india') {
      put(S, 'house_in', -7 * f, 8, Math.PI, 0.95); put(S, 'house_in', 8 * f, -8, 0, 0.82); if (r() < 0.6) put(S, 'house_in', -11 * f, -10, f * Math.PI / 2, 0.72);
      put(S, 'tree_banyan', 14 * f, 9, 0, 0.9, 0.2); line(S, la < 24 ? 'tree_palm' : 'tree_oak', 3, -20 * f, 20, 7 * f, 0.9); line(S, 'hay', 3, 1 * f, 3, 3.6 * f, 0.7); return;
    }
    if (kind === 'china') {
      put(S, 'farm_cn', -3 * f, 4, Math.PI, 1); if (r() < 0.55) put(S, 'ea_home_a', 15 * f, -8, -f * Math.PI / 2, 0.85); line(S, 'tree_bamboo', 3, -17 * f, -13, 6 * f, 0.9);
      if (la > 33) line(S, 'tree_poplar', 4, -14 * f, 19, 6 * f, 0.9); else line(S, 'tree_red_pine', 2, 13 * f, 14, 6 * f, 0.85); line(S, 'hay', 2, 6 * f, -14, 4 * f, 0.7); return;
    }
    put(S, 'stilt_house', -7 * f, 7, Math.PI, 0.95, 0); put(S, 'stilt_house', 7 * f, 5, Math.PI + 0.3, 0.8, 0); if (r() < 0.6) put(S, 'stilt_house', 3 * f, -12, 0.2, 0.85, 0);
    for (let q = 0; q < 6; q++) put(S, q % 4 === 3 ? 'tree_banyan' : 'tree_palm', Math.cos(q * 1.05 + 0.3) * 19, Math.sin(q * 1.05 + 0.3) * 19, r() * 6.283, 0.8 + 0.3 * r(), 0.2);
  });

  // Villages on the rice steps: two or three houses on a level spot between the terraces.
  spread([[-8.7, 28.3, 79, 121.5]], 88, 0.7, 14, (la, lo, d) => { if (riceSteps(la, lo) < 0.5) return false; const H = h(d); return H > WATER + 2 && H < 60 && wet(d) > 11 && roomy(la, lo, 9) && fall(la, lo, 7, H, 2.6) < 2.6 && !rock(d, 6); }, S => {
    const k = S.lo < 90 ? 'house_in' : S.la > 24 ? 'farm_cn' : 'stilt_house', s = k === 'farm_cn' ? 0.72 : 0.8; put(S, k, 0, 0, 0, s, 0.1); if (r() < 0.7) put(S, k, 14, 4 - 8 * r(), r() - 0.5, s * 0.95, 0.1); line(S, S.lo < 90 ? 'tree_pine' : S.la > 22 ? 'tree_bamboo' : 'tree_palm', 3, -10, -8, 7, 0.9);
  });

  // Yurts, two to four together, on the grass of Mongolia, Kazakhstan and the Kirghiz pastures.
  if (kinds.yurt) spread([[43.4, 50.4, 90, 118.6], [44.6, 50, 57, 84], [41, 42.8, 73.6, 79.4], [36.4, 38.2, 98, 100.6]], 150, 0.62, 10, (la, lo, d) => { const H = h(d); return H > WATER + 1.3 && H < 62 && wet(d) > 12 && roomy(la, lo, 13) && fall(la, lo, 11, H, 2.2) < 2.2 && !rock(d, 9); }, S => {
    put(S, 'yurt', 0, 0, 0, 1.05, 0.1); put(S, 'yurt', 11, 3, 0.4, 0.9, 0.1); if (r() < 0.6) put(S, 'yurt', -10, 4, -0.4, 0.95, 0.1); if (r() < 0.35) put(S, 'yurt', 3, -12, 0.1, 0.8, 0.1);
  });

  // White houses on the high plain and in its valleys, with a small stupa here and there.
  spread([[28.2, 36.4, 78, 102.6]], 118, 0.72, 16, (la, lo, d) => { if (highPlain(la, lo) < 0.4) return false; const H = h(d); return H > WATER + 2 && H < 88 && wet(d) > 11 && roomy(la, lo, 11) && fall(la, lo, 9, H, 3) < 3 && !rock(d, 8); }, S => {
    put(S, 'house_ti', 0, 0, 0, 0.95, 0.1); if (r() < 0.7) put(S, 'house_ti', 14, 3, 0.3, 0.8, 0.1); if (r() < 0.4) put(S, 'house_ti', -13, -4, -0.3, 0.75, 0.1); if (r() < 0.35) put(S, 'stupa_white', 4, 15, 0, 0.36);
  });

  // Log houses by the rivers and shores of Siberia.
  spread([[50, 67, 60, 142], [51, 59, 156, 163]], 175, 0.6, 14, (la, lo, d) => { const H = h(d), w = wet(d); return H > WATER + 1.3 && H < 40 && (w < 36 ? w > 8 : H < WATER + 4 && w > 90) && roomy(la, lo, 9) && fall(la, lo, 8, H, 2.2) < 2.2 && !rock(d, 6); }, S => {
    put(S, 'izba', 0, 0, 0, 0.95); if (r() < 0.65) put(S, 'izba', 13, 4, 0.5, 0.8); if (r() < 0.4) put(S, 'izba', -12, -3, -0.4, 0.75); line(S, 'tree_birch', 2, -8, -10, 15, 0.85);
  });

  // Houses on stilts by the water of the tropics.
  if (kinds.stilt_house) spread([[-9.6, 22, 92.5, 109.4], [-10.6, 19, 109.4, 126.8], [-10, 0, 126.8, 152]], 128, 0.6, 14, (la, lo, d) => { const H = h(d), w = wet(d); return H > WATER + 1.1 && H < 24 && (w < 26 ? w > 7 : H < WATER + 3.4) && roomy(la, lo, 8) && fall(la, lo, 7, H, 2.2) < 2.2 && !rock(d, 6); }, S => {
    put(S, 'stilt_house', 0, 0, 0, 0.9, 0); put(S, 'stilt_house', 11, 2, 0.25, 0.78, 0); if (r() < 0.5) put(S, 'stilt_house', -11, 3, -0.3, 0.74, 0); line(S, 'tree_palm', 3, -9, -9, 8, 0.95);
  });

  // Thatched farmhouses in Japan's mountain valleys.
  spread([[34.4, 40.6, 136, 141.4], [32, 35, 130.4, 135.4]], 74, 0.6, 14, (la, lo, d) => { if (!inJapan(la, lo) || inPlace(d, la, lo, 10)) return false; const H = h(d); return H > WATER + 2 && H < 46 && wet(d) > 9 && roomy(la, lo, 10) && fall(la, lo, 8, H, 2.8) < 2.8 && !rock(d, 7); }, S => {
    put(S, 'minka', 0, 0, 0, 0.9); if (r() < 0.6) put(S, 'minka', 14, 5 - 9 * r(), 0.3, 0.78); line(S, r() < 0.6 ? 'tree_sakura' : 'tree_red_pine', 3, -9, -10, 7, 0.85);
  });
  return sites;
}
const lo_jp = lo => lo > 129;
// The turn, as put() in farmsteads.js works it out, of a thing whose x axis points a radians north of east.
const Y = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion();
function yawOf(step, S, a) { const o = step(S.la, S.lo, Math.cos(a), Math.sin(a)).sub(S.d).applyQuaternion(Q.setFromUnitVectors(Y, S.d).invert()); return Math.atan2(-o.z, o.x); }
