// Africa's countryside: homesteads of round huts beside a pen of thorns, granaries, mud houses among date palms along the Nile and in the Maghreb, white farms with vines at
// the Cape, and herdsmen's camps out on the savanna. Set with the same tools as the farms of the other continents (farmsteads.js). Scenery only. The famous places are built by hand (sim/places/).
import { R, WATER, heightDir, inlandDir, rockAround } from '../sim/planet.js';
import { blockedAt } from '../sim/settlements.js';
import { FARMS_AF, inAfrica, plantsAfrica, ribbonAt, savanna } from '../sim/africa.js';
import { YARD, addYard } from '../sim/yards.js';
import { rng } from '../sim/dice.js';

const DEG = 180 / Math.PI / R, CELL = 142;

export function addAfrica({ kinds, step, farmAt, free, fall, put }) {
  if (!kinds.af_hut_a) return [];
  const r = rng(9923), sites = [], cos = la => Math.cos(la * Math.PI / 180), h = d => heightDir(d.x, d.y, d.z), wet = d => inlandDir(d.x, d.y, d.z)?.d ?? 999, rock = (d, m) => rockAround([d.x, d.y, d.z], m);
  const roomy = (la, lo, m) => free(la, lo, 1) && free(la, lo, m * 0.5) && free(la, lo, m), seen = new Set();
  const spread = (boxes, cell, share, tries, ok, then) => {   // as in farmsEurope.js: one try per cell
    seen.clear();
    for (const [a, b, c, e] of boxes) for (let i = Math.floor(a / DEG / cell); i < b / DEG / cell; i++) {
      const w = cell * DEG / cos((i + 0.5) * cell * DEG);
      for (let j = Math.floor(c / w); j < e / w; j++) {
        const id = i * 10000 + j; if (seen.has(id)) continue; seen.add(id); if (r() > share) continue;
        for (let k = 0; k < tries; k++) { const la = (i + 0.15 + 0.7 * r()) * cell * DEG, lo = (j + 0.15 + 0.7 * r()) * w, d = step(la, lo, 0, 0); if (!inAfrica(la, lo) || !ok(la, lo, d)) continue; const S = { la, lo, yaw: r() * 6.283, d }; then(S); sites.push(S); break; }
      }
    }
  };
  const line = (S, kind, n, x, z, dx, size, dz = 0) => { for (let k = 0; k < n; k++) put(S, kind, x + k * dx + r() * 1.5, z + k * dz + r() * 1.5, r() * 6.283, size * (0.85 + 0.3 * r()), 0.2); };
  // Round huts in a half circle round the pen, their doors to the middle.
  const huts = (S, n, rad, pen) => {
    if (pen) put(S, 'af_kraal', 0, -3, 0, 0.9, 0.1);
    for (let k = 0; k < n; k++) { const t = 0.5 + k * (2.2 / Math.max(1, n - 1)) + 0.15 * r(), x = Math.cos(t) * rad, z = Math.sin(t) * rad; put(S, k % 3 === 1 ? 'af_hut_b' : 'af_hut_a', x, z, Math.atan2(-x, -z), 0.85 + 0.2 * r(), 0.1); }
    if (r() < 0.75) put(S, 'af_granary', -rad * 0.92, 1.5, r() * 6, 0.9 + 0.2 * r(), 0.1); if (r() < 0.45) put(S, 'af_granary', -rad * 0.92, 5.5, r() * 6, 0.8 + 0.2 * r(), 0.1);
  };

  spread(FARMS_AF, CELL, 0.82, 6, (la, lo, d) => { if (!roomy(la, lo, YARD * 0.8)) return false; const [f, H] = farmAt(d); return f > 0.45 && H < 60 && !blockedAt([d.x, d.y, d.z], 12, YARD) && wet(d) > YARD * 0.8 + 4 && fall(la, lo, YARD * 0.8, H, 3.6) < 3.6; }, S => {
    const { la, lo } = S, kind = plantsAfrica(la, lo), f = r() < 0.5 ? 1 : -1; addYard(S.d);
    if (kind === 'maghreb' || la > 20) {
      put(S, 'dm_home_b', -5 * f, 8, Math.PI, 0.9); put(S, r() < 0.5 ? 'dm_home_d' : 'dm_home_a', 9 * f, -5, -f * Math.PI / 2, 0.82);
      for (let q = 0; q < 6; q++) put(S, la > 33.5 ? (q % 3 ? 'tree_olive' : 'tree_cypress') : 'tree_date_palm', (-20 + q * 7) * f + r() * 2, (q % 2 ? 19 : 24) + r() * 2, r() * 6.283, 0.8 + 0.3 * r(), 0.2); return;
    }
    if (kind === 'cape' || (la < -25 && lo > 25 && lo < 29.6 && r() < 0.6)) {   // farms of the Cape and the Highveld
      put(S, 'farmhouse', -6 * f, 9, Math.PI, 0.9); put(S, 'barn', 8 * f, -11, 0, 0.8); if (kinds.windpump && kind !== 'cape') put(S, 'windpump', -15 * f, -9, r() * 6, 0.9);
      if (kind === 'cape' && kinds.crop_vineyard) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) put(S, 'crop_vineyard', (27 + 12 * i) * f, -7 + 12 * j, 0, 0.95, 0.12);
      line(S, 'tree_oak', 3, -19 * f, 21, 8 * f, 0.9); return;
    }
    huts(S, 3 + Math.floor(r() * 3), 11.5, r() < 0.7); const jungle = kind === 'jungle';
    line(S, jungle ? 'tree_palm' : 'tree_thorn', 2 + Math.floor(r() * 2), -18 * f, 19, 13 * f, 0.9);
    if (kinds.crop_corn && r() < 0.55) for (let i = 0; i < 2; i++) put(S, 'crop_corn', (22 + 12 * i) * f, 2, 0, 0.9, 0.12);
  });

  // Small mud houses all along the Nile and the other rivers of the desert.
  spread([[15.2, 31, 30, 34.4], [12.6, 17.4, -16.6, 3], [28.6, 31.4, -9, -5.6]], 96, 0.7, 12, (la, lo, d) => { if (ribbonAt(la, lo) < 0.35) return false; const H = h(d); return H > WATER + 1.3 && H < 50 && wet(d) > 13 && roomy(la, lo, 10) && fall(la, lo, 8, H, 2.4) < 2.4 && !rock(d, 7) && !blockedAt([d.x, d.y, d.z], 8, 14); }, S => {
    put(S, 'dm_home_a', 0, 0, 0, 0.8, 0.1); if (r() < 0.7) put(S, 'dm_home_c', 12, 3, 0.2, 0.75, 0.1); line(S, 'tree_date_palm', 4, -13, -9, 7, 0.9); 
  });

  // Out on the golden plains: herdsmen's camps, a pen and three to six huts.
  spread([[9.6, 16.8, -16, 35], [-9, 4.4, 33.6, 41], [4, 11.4, 35, 47], [-27.6, -15.6, 18, 34], [-24.6, -16, 43.6, 46.4]], 330, 0.62, 9, (la, lo, d) => { if (savanna(la, lo) < 0.4 || farmAt(d)[0] > 0.3) return false; const H = h(d); return H > WATER + 1.5 && H < 58 && wet(d) > 20 && roomy(la, lo, 17) && fall(la, lo, 14, H, 2.4) < 2.4 && !rock(d, 14) && !blockedAt([d.x, d.y, d.z], 12, 20); }, S => { huts(S, 3 + Math.floor(r() * 4), 12, true); if (r() < 0.5) put(S, 'tree_thorn', 17, -8, r() * 6, 1, 0.2); });
  return sites;
}
