// Europe's countryside: farms that differ from land to land (a mill and poplars in Holland, a finca with olives or vines in the south, a red cabin and
// birches in the north, a barn with silos in the east), chalets on the Alps' meadows, cabins by the lakes of the north, castles, and white chapels on
// the Greek islands. Set with the same tools as North America's farmsteads (farmsteads.js). Scenery only.
import { R, WATER, dirOfGeo, geoOfDir, heightDir, inlandDir, rockAround } from '../sim/planet.js';
import { blockedAt } from '../sim/settlements.js';
import { FARMS_EU, plantsEurope } from '../sim/europe.js';
import { inPlace } from '../sim/places.js';
import { YARD, addYard } from '../sim/yards.js';
import { rng } from '../sim/dice.js';

const DEG = 180 / Math.PI / R, CELL = 165;
const VINES = [[44.2, 45.8, -1, 1], [46, 49.6, 3.4, 5.5], [48.9, 50.4, 7.2, 9], [42.5, 44.2, 10.2, 12.6], [41.8, 42.9, -3.5, -1], [40.5, 41.7, -8.5, -6.2], [44.4, 45.3, 7.4, 9.3], [42.9, 44, 1.6, 4.1], [45.8, 48.1, 27.7, 29.9], [41.2, 42.3, 43.9, 46.7]];
const SUNFLOWERS = [[46.2, 50.3, 29.6, 41.2], [45.7, 47.8, 17.6, 22.3], [42.9, 45.2, 23, 28.8], [40.9, 42.5, -5.9, -3.2]];
const inBox = (B, la, lo) => B.some(([a, b, c, d]) => la > a && la < b && lo > c && lo < d);
const farmKind = (la, lo) => (la > 51.3 && la < 53.5 && lo > 3.9 && lo < 7.1 ? 'dutch' : la > 57.4 && lo > 4 ? 'north' : plantsEurope(la, lo) === 'south' ? (la > 38.4 && la < 40.3 && lo > -4.4 && lo < -1.2 ? 'mancha' : 'south') : lo > 21.5 ? 'east' : 'west');

// Castles, close to where real ones stand: Chambord, Segovia, Bran, Malbork, Trakai, Kamianets, Olavinlinna, Kronborg, Ljubljana, Bodiam, Sirmione. (Neuschwanstein, the Marksburg, Prague's, Carcassonne, Lisbon's, Edinburgh and the other British ones belong to places built by hand.)
const CASTLES = [[47.6, 1.5], [41.0, -4.1], [45.9, 25.3], [54.0, 19.0], [54.6, 24.9], [48.7, 26.6], [61.9, 28.8], [56.0, 12.5], [46.1, 14.6], [51.0, 0.6], [45.5, 10.7]];

export function addEurope({ kinds, step, farmAt, free, fall, put, turn, clears }) {
  const r = rng(5519), sites = [], cos = la => Math.cos(la * Math.PI / 180), h = d => heightDir(d.x, d.y, d.z), wet = d => inlandDir(d.x, d.y, d.z)?.d ?? 999;
  const roomy = (la, lo, m) => free(la, lo, 1) && free(la, lo, m * 0.5) && free(la, lo, m);
  // One try per cell of a list of boxes: ok(la, lo, d) says whether something may stand there.
  const spread = (boxes, cell, share, tries, ok, then) => {
    const seen = new Set();
    for (const [a, b, c, e] of boxes) for (let i = Math.floor(a / DEG / cell); i < b / DEG / cell; i++) {
      const w = cell * DEG / cos((i + 0.5) * cell * DEG);
      for (let j = Math.floor(c / w); j < e / w; j++) {
        const id = i * 10000 + j; if (seen.has(id)) continue; seen.add(id); if (r() > share) continue;
        for (let k = 0; k < tries; k++) { const la = (i + 0.15 + 0.7 * r()) * cell * DEG, lo = (j + 0.15 + 0.7 * r()) * w, d = step(la, lo, 0, 0); if (!ok(la, lo, d)) continue; const S = { la, lo, yaw: r() * 6.283, d }; then(S); sites.push(S); break; }
      }
    }
  };
  const place = (S, x, z) => { const c = Math.cos(S.yaw), s = Math.sin(S.yaw); return step(S.la, S.lo, x * c + z * s, x * s - z * c); };
  // Rows of a crop beside the yard, on open ground.
  const rows = (S, crop, flip) => {
    if (!kinds[crop]) return; addYard(place(S, 50 * flip, -2));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = (32 + i * 12) * flip, z = -14 + j * 12, p = place(S, x, z); if (!clears.has([p.x, p.y, p.z]) && farmAt(p)[0] > 0.3 && wet(p) > 9) put(S, crop, x, z, 0, 1, 0.12); }
  };
  const mill = (S, x, z, size) => turn(put(S, 'mill', x, z, r() * 6.283, size), 'mill_rotor', [3.9, 10.6, 0], 0.5 + r() * 0.3, size);
  const line = (S, kind, n, x, z, dx, size) => { for (let k = 0; k < n; k++) put(S, kind, x + k * dx + r() * 1.5, z + r() * 1.5, r() * 6.283, size * (0.85 + 0.3 * r()), 0.2); };

  // Castles first: they need the most room. The highest good spot near the real place wins (8 m farther off has to be 1 m higher).
  if (kinds.castle) for (const [a, b] of CASTLES) {
    let best = null;
    for (let k = 0; k < 260; k++) {
      const m = 20 + 150 * Math.sqrt(k / 260), t = k * 2.39996, la = a + Math.sin(t) * m * DEG, lo = b + Math.cos(t) * m * DEG / cos(la), d = step(la, lo, 0, 0), H = h(d), v = H - m / 8;
      if (H < WATER + 1.4 || H > 62 || wet(d) < 21 || (best && v < best.v + 0.3) || !roomy(la, lo, 19) || fall(la, lo, 16, H) > 3.6 || rockAround([d.x, d.y, d.z], 14)) continue;
      best = { la, lo, d, v };
    }
    if (!best) continue;
    const S = { la: best.la, lo: best.lo, yaw: r() * 6.283, d: best.d }; addYard(S.d); put(S, 'castle', 0, 0, 0, 0.92, 0.15); sites.push(S);
  }

  // Windmills: all over Holland, and white ones on the plain of La Mancha.
  spread([[51.4, 53.4, 4.2, 7]], 72, 0.9, 14, (la, lo, d) => { const H = h(d); return H > WATER + 1.2 && H < 30 && wet(d) > 9 && roomy(la, lo, 8) && fall(la, lo, 5, H, 1.8) < 1.8; }, S => { if (inPlace([S.d.x, S.d.y, S.d.z], S.la, S.lo, 6)) { for (let i = 0; i < 14; i++) r(); return; } mill(S, 0, 0, 0.95); line(S, 'tree_poplar', 4, -14, 12, 6.5, 0.9); });   // none in a place built by hand; as many throws of the dice, so that nothing else moves
  spread([[38.5, 40.2, -4.4, -1.2]], 88, 0.8, 10, (la, lo, d) => { const H = h(d); return H > WATER + 1.2 && H < 44 && wet(d) > 9 && !inPlace(d, la, lo) && roomy(la, lo, 8) && fall(la, lo, 5, H, 1.8) < 1.8 && !rockAround([d.x, d.y, d.z], 6); }, S => { mill(S, 0, 0, 0.8); if (r() < 0.6) mill(S, 15, 6, 0.72); });

  // Farms on the farm land.
  spread(FARMS_EU, CELL, 0.8, 6, (la, lo, d) => { if (!roomy(la, lo, YARD)) return false; const [f, H] = farmAt(d); return f > 0.55 && H < 40 && !blockedAt([d.x, d.y, d.z], 12, YARD) && wet(d) > YARD + 6 && fall(la, lo, YARD, H, 3.4) < 3.4; }, S => {
    const { la, lo } = S, kind = farmKind(la, lo), f = r() < 0.5 ? 1 : -1; addYard(S.d);
    if (kind === 'dutch') {
      mill(S, 11 * f, -8, 1); put(S, 'farmhouse', -7 * f, 11, Math.PI, 0.85); put(S, 'barn', -9 * f, -13, 0, 0.8);
      line(S, 'tree_poplar', 6, -20 * f, 24, 6.5 * f, 0.95); return;
    }
    if (kind === 'north') {
      put(S, 'cabin_red', -7 * f, 10, Math.PI, 1.05); put(S, 'barn', 7 * f, -11, 0, 0.85); if (r() < 0.5) put(S, 'cabin_red', -14 * f, -8, Math.PI / 2, 0.8);
      line(S, 'tree_birch', 4, -18 * f, 23, 8 * f, 0.9); line(S, 'hay', 3, 14 * f, 8, 3.6 * f, 0.85); return;
    }
    if (kind === 'south' || kind === 'mancha') {
      put(S, 'house', -4 * f, 8, Math.PI, 1.1); put(S, 'house', 11 * f, -4, -f * Math.PI / 2, 0.8);
      line(S, 'tree_cypress', 5, -18 * f, 20, 5 * f, 0.85); put(S, 'tree_umbrella', -17 * f, -4, r() * 6.283, 1, 0.2);
      if (kind === 'mancha' || r() < 0.12) mill(S, -9 * f, -14, 0.8);
      if (inBox(VINES, la, lo) || r() < 0.3) rows(S, 'crop_vineyard', f);
      else for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const x = (31 + i * 8) * f, z = -13 + j * 8, p = place(S, x, z); if (!clears.has([p.x, p.y, p.z]) && farmAt(p)[0] > 0.2 && wet(p) > 6) put(S, 'tree_olive', x + r(), z + r(), r() * 6.283, 0.8 + 0.3 * r(), 0.15); }   // an olive grove
      return;
    }
    put(S, 'barn', 5 * f, -13, 0, 0.9); put(S, 'farmhouse', -7 * f, 13, Math.PI, 0.85);
    if (kind === 'east') { put(S, 'silo', 17.5 * f, -14, 0, 0.9); if (r() < 0.22) mill(S, -17 * f, -10, 0.9); }
    line(S, kind === 'west' && r() < 0.6 ? 'tree_poplar' : 'tree_oak', 4 + Math.floor(r() * 2), -19 * f, 23, 7 * f, 0.88);
    line(S, 'hay', 2 + Math.floor(r() * 3), 12 * f, 6, 4.2 * f, 0.85);
    if (inBox(VINES, la, lo)) rows(S, 'crop_vineyard', f); else if (inBox(SUNFLOWERS, la, lo)) rows(S, 'crop_sunflower', f); else if (r() < 0.25) rows(S, 'crop_corn', f);
  });

  // Chalets on the meadows between the Alps' walls, two or three together.
  spread([[44.3, 47.9, 6, 15.4]], 50, 0.85, 14, (la, lo, d) => { const H = h(d); return H > 7 && H < 60 && wet(d) > 14 && roomy(la, lo, 11) && fall(la, lo, 9, H, 2.8) < 2.8 && !rockAround([d.x, d.y, d.z], 8) && rockAround([d.x, d.y, d.z], 84, 28); }, S => {
    put(S, 'chalet', 0, 0, 0, 0.95); if (r() < 0.6) put(S, 'chalet', 15, 4 - 8 * r(), r() - 0.5, 0.8); if (r() < 0.3) put(S, 'chalet', -14, -7, 0.4, 0.75);
    line(S, 'tree_pine', 3, -9, -10, 7, 0.8); put(S, 'hay', 6, 9, r(), 0.7);
  });

  // Red cabins by the lakes and shores of the north.
  spread([[58, 68.5, 5, 31]], 135, 0.62, 12, (la, lo, d) => { const H = h(d), w = wet(d); return H > WATER + 1.3 && H < 34 && (w < 34 ? w > 8 : H < WATER + 4.5) && roomy(la, lo, 8) && fall(la, lo, 7, H, 2) < 2 && !rockAround([d.x, d.y, d.z], 6); }, S => {
    if (inPlace([S.d.x, S.d.y, S.d.z], S.la, S.lo, 6)) { for (let i = 0; i < 7; i++) r(); return; }   // the same for the cabins
    put(S, 'cabin_red', 0, 0, 0, 0.95); if (r() < 0.45) put(S, 'cabin_red', 12, 5, 1.2, 0.75); line(S, 'tree_birch', 2, -9, -8, 15, 0.85);
  });

  // Chapels on the Greek islands and capes.
  if (kinds.chapel_greek) spread([[34.8, 38.6, 22.6, 28.4]], 58, 0.75, 50, (la, lo, d) => { const H = h(d); return H > WATER + 1.4 && H < 30 && !inPlace(d, la, lo) && roomy(la, lo, 6) && fall(la, lo, 5, H, 3.6) < 3.6; }, S => { put(S, 'chapel_greek', 0, 0, 0, 0.9); put(S, 'tree_cypress', 8, 3, 0, 0.75, 0.2); if (r() < 0.6) put(S, 'house', -13, 2, 0.4, 0.75); });
  return sites;
}
