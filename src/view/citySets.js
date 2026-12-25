// What stands at an exact place in the five big cities of South America, on top of what the town planner builds (sim/southamerica.js: `sets`): the statue on its
// mountain, houses up the hillsides, cable cars and the funicular, Buenos Aires' harbour quay, Rio's promenade, São Paulo's bridge, and the Boca stadium.
// The models go into decor's lists; quay, promenade, ropes and rails are ribbons of their own, built when the camera first comes near.
import * as THREE from 'three';
import { R, WATER, dirOfGeo, geoOfDir, heightDir } from '../sim/planet.js';
import { meshHeightDir, tileOfDir } from '../sim/tiles.js';
import { PLACES, townOf } from '../sim/places.js';
import { CITIES_SA, geoIn, hillAt, shoreLine, inland } from '../sim/southamerica.js';
import { townRadius } from '../sim/townplan.js';
import { STADIUM } from '../sim/stadium.js';
import { Strips, yawFor } from './towns.js';
import { mats, rng } from './toy.js';

const Y = new THREE.Vector3(0, 1, 0), V3 = a => new THREE.Vector3(a[0], a[1], a[2]), col = Object.fromEntries(Object.entries({
  road: '#979ea5', pave: '#dccbb0', walk: '#c99f86', kerb: '#e9dfca', brick: '#a4553c', brickDark: '#7f3f2e', iron: '#3d4650', white: '#f4f1e8', black: '#3a3d42', rope: '#4a4f57', rail: '#6d7278', sleeper: '#8a6a4c', bed: '#b7a184', flank: '#c9b796',
}).map(([k, v]) => [k, new THREE.Color(v)]));

// kinds, byTile, clears: decor's. addMover(obj, dir, run, range): something shown and moved while the camera is near.
export function addCitySets({ kinds, byTile, clears, models, addMover, plans }) {
  const r = rng(6151);
  for (const c of [...CITIES_SA, ...PLACES.map(townOf).filter(Boolean)]) {
    const dirAt = (x, y) => dirOfGeo(...geoIn(c, x, y)), at = (x, y) => V3(dirAt(x, y)), F = { dir: dirAt }, up = (x, y) => { const d = dirAt(x, y); return meshHeightDir(d[0], d[1], d[2]); }, land = (x, y) => { const d = dirAt(x, y); return heightDir(d[0], d[1], d[2]); };
    const facing = (d, x, y, fx, fy) => { const q = at(x + fx, y + fy).sub(d); return yawFor(d, [q.x, q.y, q.z]); };
    // One model at (x, y), its front toward (fx, fy). h: the height its foot stands on (else the ground there).
    const set = (kind, x, y, fx, fy, { h = null, size = 1, sink = 0.15, room = 0, color, town = true } = {}) => {
      if (!kinds[kind]) return null;
      const d = at(x, y), id = tileOfDir(d.x, d.y, d.z).id, H = (h ?? up(x, y)) - sink; if (!byTile.has(id)) byTile.set(id, {});
      (byTile.get(id)[kind] ||= []).push({ d, h: H, scale: new THREE.Vector3(size, size, size), yaw: facing(d, x, y, fx, fy), color }); if (room) clears.add(d, room, town); return { d, h: H, x, y };
    };
    const clearBox = (x, y, w, dp, turn, step = 7) => { const a = Math.cos(turn), b = Math.sin(turn); for (let i = -w / 2; i <= w / 2; i += step) for (let j = -dp / 2; j <= dp / 2; j += step) clears.add(at(x + i * a - j * b, y + i * b + j * a), step * 0.75, true); };
    const S = c.sets || {}, near = []; let line = null;
    if (c.guide) line = shoreLine(c.guide, land);
    // The jungle stays out of the city; the trees in it are the planner's.
    if (c.hills || c.style === 'sp') { const rad = townRadius('city', c.size) * 1.02; for (let x = -rad; x <= rad; x += 9) for (let y = -rad; y <= rad; y += 9) if (Math.hypot(x, y) < rad && r() > 0.1) { const [la, lo] = geoIn(c, x, y); if (hillAt(la, lo).h < WATER + 3) clears.add(at(x, y), 7); } }

    if (c.stadium) {
      const [x, y] = [(STADIUM.at[1] - c.at[1]) * c.k, (STADIUM.at[0] - c.at[0]) * R * Math.PI / 180], a = STADIUM.front * Math.PI / 180;
      const h = Math.max(up(x, y), up(x + 40, y + 20), up(x - 40, y - 20)); STADIUM.level = h - 0.12; set('boca_stadium', x, y, Math.sin(a), Math.cos(a), { sink: 0.12, h }); clearBox(x, y, STADIUM.size[0] + 24, STADIUM.size[1] + 24, (90 - STADIUM.heading) * Math.PI / 180);
      // A paved forecourt round it, with trees and lamps along its edge.
      const t0 = (90 - STADIUM.heading) * Math.PI / 180, C = Math.cos(t0), Q = Math.sin(t0), [W, H] = STADIUM.size, rim = (t, o) => { const e = 0.36, ca = Math.cos(t), sa = Math.sin(t), u = Math.sign(ca) * Math.abs(ca) ** e * (W / 2 + o), v = Math.sign(sa) * Math.abs(sa) ** e * (H / 2 + o); return [x + u * C - v * Q, y + u * Q + v * C]; };
      near.push(B => { const lane = (o0, o1, lift, color) => { const rows = []; for (let i = 0; i <= 72; i++) { const p = rim(i / 72 * 2 * Math.PI, o0), q = rim(i / 72 * 2 * Math.PI, o1); rows.push([p[0], p[1], up(...p), q[0], q[1], up(...q)]); } B.strip(F, rows, lift, color); }; lane(-9, 7.4, 0.2, col.pave); lane(7.4, 8.2, 0.24, col.kerb); });
      for (let i = 0; i < 40; i++) { const t = (i + 0.5) / 40 * 2 * Math.PI, p = rim(t, 6.2); if (i % 5 === 2) set('lamp', p[0], p[1], x - p[0], y - p[1], {}); else if (i % 5 !== 0) set(i % 3 ? 'tree_jacaranda' : 'tree_royal_palm', p[0], p[1], 0, 1, { size: 0.6 }); }
    }
    // A road from an open end (x, y), leaving it along (fx, fy), to the nearest street ahead.
    const link = (x, y, fx, fy, w = 5.4) => {
      const G = V3(dirAt(0, 0)), plan = plans.find(p => p.c[0] * G.x + p.c[1] * G.y + p.c[2] * G.z > 0.99999); let best = null, m = 90;
      for (const road of plan?.roads || []) for (const [px, py] of road.pts) { const dx = px - x, dy = py - y, l = Math.hypot(dx, dy), q = l * (1.6 - (dx * fx + dy * fy) / (l || 1)); if (l > 6 && q < m) { m = q; best = [px, py, l]; } }
      if (!best) return; const [px, py, l] = best, P = []; for (let i = 0, n = Math.ceil(l / 3); i <= n; i++) { const t = i / n, a = (1 - t) ** 2, b = 2 * t * (1 - t), e = t * t; P.push([a * x + b * (x + fx * l * 0.5) + e * px, a * y + b * (y + fy * l * 0.5) + e * py]); }
      for (const [a, b] of P) clears.add(at(a, b), w / 2 + 2, true);
      near.push(B => B.strip(F, P.map(([a, b], i) => { const p = P[Math.max(0, i - 1)], q = P[Math.min(P.length - 1, i + 1)], k = Math.hypot(q[0] - p[0], q[1] - p[1]), u = -(q[1] - p[1]) / k * w / 2, v = (q[0] - p[0]) / k * w / 2; return [a - u, b - v, up(a - u, b - v), a + u, b + v, up(a + u, b + v)]; }), 0.27, col.road));
    };
    for (const [kind, x, y, turn, size] of S.things || []) { const k = kinds[kind]; if (!k) continue; set(kind, x, y, Math.sin(turn), -Math.cos(turn), { size }); k.geo.boundingBox || k.geo.computeBoundingBox(); const b = k.geo.boundingBox; clearBox(x, y, (b.max.x - b.min.x) * size, (b.max.z - b.min.z) * size, turn);
      if (kind === 'sp_bridge') for (const i of [-1, 1]) for (const j of [-1, 1]) { const u = 65 * i, v = 18 * j, C = Math.cos(turn), Q = Math.sin(turn), l = Math.hypot(1, 0.45); link(x + u * C - v * Q, y + u * Q + v * C, (i * C - j * 0.45 * Q) / l, (i * Q + j * 0.45 * C) / l); } }
    if (S.arches) { const { x, y, n, turn } = S.arches, a = Math.cos(turn), b = Math.sin(turn); let low = 1e9; for (let i = 0; i < n; i++) low = Math.min(low, up(x + (i - (n - 1) / 2) * 16 * a, y + (i - (n - 1) / 2) * 16 * b)); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 16; set('rio_arches', x + o * a, y + o * b, b, -a, { h: low + 0.5, sink: 0.6 }); } clearBox(x, y, n * 16, 8, turn); }

    // Up on the mountain: the highest spot near its middle.
    const top = (hx, hy, reach) => { let best = [hx, hy, -1e9]; for (let i = -reach; i <= reach; i += 2) for (let j = -reach; j <= reach; j += 2) { const h = up(hx + i, hy + j); if (h > best[2]) best = [hx + i, hy + j, h]; } return best; };
    const onRidge = (P, t) => { let all = 0; for (let i = 1; i < P.length; i++) all += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); let s = t * all; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (s <= l) return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * s / l, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * s / l]; s -= l; } return P.at(-1); };
    if (S.statue) {
      const { kind, hill = 0, ridge, face } = S.statue, [mx, my] = ridge ? onRidge(c.hills[hill][1], ridge) : c.hills[hill].slice(1, 3), [x, y, h] = top(mx, my, ridge ? 14 : 18), a = face * Math.PI / 180;
      set(kind, x, y, Math.sin(a), Math.cos(a), { h, sink: 0.8, room: kind === 'rio_christ' ? 13 : 21, size: kind === 'bog_monserrate' ? 1.35 : 1 }); S.statue.at = [x, y, h];
    }
    // Houses up a hillside, from its foot to two thirds of the way up, on the side of the city: rows along the slope, each looking down.
    for (const n of S.favela || []) {
      const [, hx, hy, rad] = c.hills[n], toCity = Math.atan2(-hy, -hx), kindsF = ['favela_a', 'favela_b', 'favela_c', 'favela_d', 'favela_e'], placed = [];
      for (let ring = 0; ring < 5; ring++) {
        const e = 0.92 - ring * 0.145, q = rad * e, step = 9.3 / q;
        for (let a = toCity - 1.45 + (ring % 2) * step / 2; a < toCity + 1.45; a += step) {
          const x = hx + Math.cos(a) * q + (r() - 0.5) * 1.2, y = hy + Math.sin(a) * q + (r() - 0.5) * 1.2, d = at(x, y); if (clears.has([d.x, d.y, d.z], true)) continue;
          const gx = up(x + 4, y) - up(x - 4, y), gy = up(x, y + 4) - up(x, y - 4), g = Math.hypot(gx, gy) / 8, h = up(x, y); if (g < 0.12 || g > 1.15 || h < WATER + 3) continue;
          if (placed.some(p => Math.hypot(p[0] - x, p[1] - y) < 7.6)) continue; placed.push([x, y]);
          set(kindsF[Math.floor(r() * 5)], x, y, -gx + (r() - 0.5) * 0.2 * g * 8, -gy + (r() - 0.5) * 0.2 * g * 8, { h, sink: 0.2, size: 0.84 + r() * 0.16, color: undefined }); clears.add(d, 6.5);
        }
      }
    }

    // ---------- Buenos Aires: a quay of brick with cranes, warehouses, jacarandas and a row of La Boca's houses ----------
    const spot = (L, t) => { const f = t * (L.length - 1), i = Math.min(L.length - 2, Math.floor(f)), k = f - i; return L[i].map((v, j) => v + (L[i + 1][j] - v) * k); };
    if (S.quay && line) {
      const Q = S.quay, n0 = Math.round(Q.from * (line.length - 1)), n1 = Math.round(Q.to * (line.length - 1)), L = line.slice(n0, n1 + 1), wide = Q.wide;
      let T = L.map(([x, y, u, v]) => Math.max(WATER + 2.2, ...[6, 12, 18, wide].map(o => land(x - u * o, y - v * o) + 0.12)));
      for (let q = 0; q < 2; q++) T = T.map((_, i) => { let m = -9; for (let j = -2; j <= 2; j++) m = Math.max(m, T[Math.min(T.length - 1, Math.max(0, i + j))]); return m; }); T = T.map((_, i) => { let s = 0; for (let j = -3; j <= 3; j++) s += T[Math.min(T.length - 1, Math.max(0, i + j))]; return s / 7; });
      const level = t => { const f = t * (T.length - 1), i = Math.min(T.length - 2, Math.floor(f)); return T[i] + (T[i + 1] - T[i]) * (f - i); }, len = (L.length - 1) * 5, on = (t, o) => { const [x, y, u, v] = spot(L, t); return [x - u * o, y - v * o, u, v]; };
      for (const [x, y, u, v] of L) for (let o = -4; o <= wide + 2; o += 5) clears.add(at(x - u * o, y - v * o), 5, true);
      const bend = t => { const a = spot(L, Math.max(0, t - 16 / len)), b = spot(L, Math.min(1, t + 16 / len)); return Math.acos(Math.min(1, a[2] * b[2] + a[3] * b[3])); };
      for (let s = 12; s < len - 10;) {                    // houses of La Boca first, warehouses after them
        const t = s / len, boca = t < Q.boca, w = boca ? 11.5 : 38; if (!boca && s < Q.boca * len + 24) { s += 3; continue; }
        if (s > len - w / 2) break; const [x, y, u, v] = on(t, boca ? 17 : 14.5);
        if (!boca && bend(t) > 0.42) { s += 5; continue; }
        set(boca ? 'ba_boca_' + 'abcdef'[Math.floor(s / 11.5) % 6] : 'ba_warehouse', x, y, u, v, { h: level(t), sink: 0.1, size: boca ? 1.12 : 1 }); s += w;
      }
      for (const t of Q.cranes) { const [x, y, u, v] = on(t, 1.5); set('ba_crane', x, y, u, v, { h: level(t), sink: 0.05 }); }
      for (let s = 6, k = 0; s < len - 3; s += 10.5, k++) { const t = s / len, [x, y] = on(t, 25); set(k % 4 === 3 ? 'tree_royal_palm' : 'tree_jacaranda', x, y, 0, 1, { h: level(t), sink: 0.1, size: 0.72 + 0.2 * r() }); }
      for (let s = 11, k = 0; s < len; s += 21, k++) { const t = s / len, [x, y, u, v] = on(t, 0.4); set('lamp', x, y, -u, -v, { h: level(t), sink: 0.02 }); }
      near.push(B => {
        const cut = (o0, h0, o1, h1, color) => B.strip(F, L.map(([x, y, u, v], i) => { const p = [x - u * o0, y - v * o0], q = [x - u * o1, y - v * o1], H = (h, a) => (h === 'land' ? Math.max(land(a[0], a[1]) + 0.04, T[i] - 3) : h === 'bed' ? WATER - 3.5 : T[i] + h); return [p[0], p[1], H(h0, p), q[0], q[1], H(h1, q)]; }), 0, color);
        const E = -3;                                    // the edge of the quay, 3 m out in the water
        cut(E - 0.5, 'bed', E - 0.25, -0.35, col.brick); cut(E - 0.45, -0.35, E - 0.4, 0.28, col.kerb); cut(E - 0.4, 0.28, E + 0.35, 0.28, col.kerb); cut(E + 0.35, 0.28, E + 0.36, 0, col.kerb);
        cut(E + 0.36, 0, 3.6, 0, col.walk); cut(3.6, 0.01, 4.1, 0.01, col.kerb); cut(4.1, 0, wide, 0, col.pave); cut(wide, 0, wide + 3, 'land', col.flank);
        for (const e of [0, L.length - 1]) { const [x, y, u, v] = L[e], rows = []; for (let o = E - 0.4; o <= wide; o += 2) rows.push([x - u * o, y - v * o, T[e], x - u * o, y - v * o, Math.min(T[e], Math.max(WATER - 3.5, land(x - u * o, y - v * o) - 1))]); B.sheet(F, rows, col.brick); }
        for (const h of [0.75, 1.15]) for (const [a, b] of [[-0.03, 0.03]]) cut(E + a, h + 0.28, E + b, h + 0.36, col.iron);
        for (let i = 0; i < L.length * 2 - 1; i++) { const t = i / (L.length * 2 - 2), [x, y] = on(t, E); B.post(F, x, y, level(t) + 0.28, 1.2, 0.07, col.iron); }
      });
    }

    // ---------- Rio: the promenade with its waves of black and white stone, palms along it ----------
    if (S.promenade && line) {
      const Q = S.promenade, L = line.slice(Math.round(Q.from * (line.length - 1)), Math.round(Q.to * (line.length - 1)) + 1), len = (L.length - 1) * 5, IN = Q.at, W = 5.4;
      for (const [x, y, u, v] of L) for (let o = -2; o <= IN + W + 8; o += 5) clears.add(at(x - u * o, y - v * o), 4.5, true);
      const on = (s, o) => { const [x, y, u, v] = spot(L, Math.min(1, s / len)); return [x - u * o, y - v * o, u, v]; };
      for (let s = 5, k = 0; s < len; s += 9.5, k++) { const [x, y, u, v] = on(s, IN - 1); set(k % 5 === 4 ? 'lamp' : k % 2 ? 'tree_royal_palm' : 'tree_palm', x, y, -u, -v, { sink: 0.15, size: k % 5 === 4 ? 1.1 : 0.8 + 0.2 * r() }); }
      near.push(B => {
        const step = 0.9, n = Math.floor(len / step), G = [], hs = i => (G[i] ||= [IN, IN + W].map(o => { const [x, y] = on(i * step, o); return up(x, y); })), h = (i, o) => { const [a, b] = hs(i); return Math.max(a, b - 0.6) + (b - a) * (o - IN) / W * 0.5; };
        const band = (f, g, lift, color) => { const rows = []; for (let i = 0; i <= n; i++) { const a = f(i * step), b = g(i * step), p = on(i * step, a), q = on(i * step, b); rows.push([p[0], p[1], h(i, a), q[0], q[1], h(i, b)]); } B.strip(F, rows, lift, color); };
        band(() => IN, () => IN + W, 0.4, Q.plain ? col.brick : col.white); band(() => IN - 0.02, () => IN, 0.4, col.kerb);
        { const rows = []; for (let i = 0; i <= n; i++) { const p = on(i * step, IN - 0.05), q = on(i * step, IN); rows.push([p[0], p[1], h(i, IN) - 1.4, q[0], q[1], h(i, IN) + 0.4]); } B.strip(F, rows, 0, col.kerb); }
        if (Q.plain) { for (const o of [0.5, W - 0.9]) band(() => IN + o, () => IN + o + 0.4, 0.43, col.white); return; }   // a plain one of warm stone with pale edges: the waves belong to Rio
        for (let k = 0; k < 3; k++) { const m = IN + 0.95 + k * 1.75, wave = (s, d) => m + d + 0.52 * Math.sin(s * 0.92) + 0.12 * Math.sin(s * 1.84); band(s => wave(s, -0.42), s => wave(s, 0.42), 0.43, col.black); }
      });
    }

    // ---------- Ropes and rails ----------
    for (const [a, b, look, o = {}] of S.cable || []) {   // o, for lines given whole: via [[x, y]…] the pylons between the ends, stations [first, last]: a station stands there instead of a pylon
      const ends = [a, b].map(([x, y], i) => { const near = S.statue?.at && Math.hypot(S.statue.at[0] - x, S.statue.at[1] - y) < 26; return look === 'rio' ? top(x, y, i || Math.hypot(x - 134, y + 60) < 5 ? 10 : 0) : near ? [x, y, up(x, y)] : [x, y, up(x, y)]; });
      const [A, Z] = ends, dx = Z[0] - A[0], dy = Z[1] - A[1], L = Math.hypot(dx, dy), fx = dx / L, fy = dy / L, posts = [A];
      if (o.via) for (const [x, y] of o.via) posts.push([x, y, up(x, y)]); else if (look !== 'rio') { const n = Math.max(1, Math.round(L / 34)); for (let k = 1; k < n; k++) { const x = A[0] + dx * k / n, y = A[1] + dy * k / n; posts.push([x, y, up(x, y)]); } }
      posts.push(Z); const last = posts.length - 1, tops = posts.map((_, i) => (o.stations && (i === 0 && o.stations[0] || i === last && o.stations[1]) ? 4.9 : 12.5));
      posts.forEach(([x, y, h], i) => (tops[i] < 5 ? set('lpb_station', x, y, fy, -fx, { h, sink: 0.1, room: 9 }) : set('cable_pylon', x, y, fx, fy, { h, sink: 0.5, room: 6 })));
      const way = u => { const f = u * (posts.length - 1), i = Math.min(posts.length - 2, Math.floor(f)), k = f - i, P = posts[i], N = posts[i + 1], l = Math.hypot(N[0] - P[0], N[1] - P[1], N[2] - P[2]); return [P[0] + (N[0] - P[0]) * k, P[1] + (N[1] - P[1]) * k, P[2] + (N[2] - P[2]) * k + tops[i] + (tops[i + 1] - tops[i]) * k - 4 * k * (1 - k) * l * 0.05]; };
      near.push(B => { for (const side of [-2.3, 2.3]) { const n = 14 * (posts.length - 1), P = []; for (let i = 0; i <= n; i++) { const [x, y, h] = way(i / n); P.push([x + fy * side, y - fx * side, h]); } B.rope(F, P, 0.09, col.rope); } });
      const cabs = ({ rio: ['cable_car'], ccs: ['cable_car_b'], bog: ['cable_car_c'], lpb: ['cable_car_d', 'cable_car_e'] }[look] || []).map(k => models[k]).filter(Boolean), m = cabs[0], n = Math.max(2, Math.round(L / 45)), speed = 7;
      if (m) {
        const g = new THREE.Group(), cars = Array.from({ length: n }, (_, i) => { const k = cabs[i % cabs.length], q = new THREE.Mesh(k.geo, k.mat); q.castShadow = true; g.add(q); return q; }), all = Math.hypot(L, Z[2] - A[2]);
        addMover(g, at((A[0] + Z[0]) / 2, (A[1] + Z[1]) / 2), t => cars.forEach((q, i) => { const w = ((t * speed / all + i * 2 / n) % 2 + 2) % 2, u = w < 1 ? w : 2 - w, side = w < 1 ? 2.3 : -2.3, [x, y, h] = way(u), d = at(x + fy * side, y - fx * side); q.position.copy(d).multiplyScalar(R + h); q.quaternion.setFromUnitVectors(Y, d).multiply(new THREE.Quaternion().setFromAxisAngle(Y, facing(d, x + fy * side, y - fx * side, fx, fy))); }), 1400);
      }
    }
    if (S.funicular) {
      const [a, b0] = S.funicular, b = S.statue?.at ? [S.statue.at[0] + (a[0] - S.statue.at[0]) * 0.2, S.statue.at[1] + (a[1] - S.statue.at[1]) * 0.2] : b0, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), fx = dx / L, fy = dy / L, n = Math.ceil(L / 2.5); let H = [];
      for (let i = 0; i <= n; i++) H.push(Math.max(...[-1.8, 0, 1.8].map(o => up(a[0] + dx * i / n + fy * o, a[1] + dy * i / n - fx * o))) + 0.25);
      for (let q = 0; q < 3; q++) H = H.map((h, i) => Math.max(h, (H[Math.max(0, i - 1)] + h + H[Math.min(n, i + 1)]) / 3)); for (let i = 0; i <= n; i++) clears.add(at(a[0] + dx * i / n, a[1] + dy * i / n), 4.5, true);
      near.push(B => {
        const lane = (o0, h0, o1, h1, color) => B.strip(F, H.map((h, i) => { const x = a[0] + dx * i / n, y = a[1] + dy * i / n; return [x + fy * o0, y - fx * o0, h + h0, x + fy * o1, y - fx * o1, h + h1]; }), 0, color);
        lane(-1.7, 0, 1.7, 0, col.bed); lane(-2.6, -2.2, -1.7, 0, col.flank); lane(1.7, 0, 2.6, -2.2, col.flank); for (const o of [-0.75, 0.75]) lane(o - 0.1, 0.16, o + 0.1, 0.16, col.rail);
        for (let i = 0; i < n; i++) for (const k of [0.25, 0.75]) { const t = (i + k) / n, h = H[i] + (H[i + 1] - H[i]) * k + 0.08, x = a[0] + dx * t, y = a[1] + dy * t, e = 0.28; B.strip(F, [-e, e].map(s => [x + fx * s - fy * 1.15, y + fy * s + fx * 1.15, h + s * (H[i + 1] - H[i]) / 2.5, x + fx * s + fy * 1.15, y + fy * s - fx * 1.15, h + s * (H[i + 1] - H[i]) / 2.5]), 0, col.sleeper); }
      });
      const m = models.bog_funicular;
      if (m) { const q = new THREE.Mesh(m.geo, m.mat), slope = Math.atan2(H[n] - H[0], L), built = 38 * Math.PI / 180; q.castShadow = true; addMover(q, at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), t => { const u = 0.5 - 0.46 * Math.cos(t * 0.13), f = u * n, i = Math.min(n - 1, Math.floor(f)), x = a[0] + dx * u, y = a[1] + dy * u, d = at(x, y), h = H[i] + (H[i + 1] - H[i]) * (f - i); q.position.copy(d).multiplyScalar(R + h + 0.15); q.quaternion.setFromUnitVectors(Y, d).multiply(new THREE.Quaternion().setFromAxisAngle(Y, facing(d, x, y, -fx, -fy))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), slope - built)); }, 1400); }
    }

    if (near.length) {
      const g = new THREE.Group(); let mesh = null;
      addMover(g, at(0, 0), () => { if (mesh) return; const B = new SetStrips(); for (const f of near) f(B); mesh = new THREE.Mesh(B.geometry(), mats.toy); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); }, 1500);
    }
  }
}

// Ribbons with the light that falls on their own slope, posts and ropes.
export class SetStrips extends Strips {
  tri(a, b, c) { this.idx.push(a, b, c); }
  point(F, x, y, h, n, color) { const d = F.dir(x, y), q = R + h; this.pos.push(d[0] * q, d[1] * q, d[2] * q); this.nor.push(...n); this.col.push(color.r, color.g, color.b); return this.pos.length / 3 - 1; }
  // A ribbon through rows of two points, its light side away from the planet (or, where it stands upright, on both sides).
  strip(F, rows, lift, color) {
    const P = rows.map(q => [[q[0], q[1], q[2] + lift], [q[3], q[4], q[5] + lift]]), W = P.map(row => row.map(([x, y, h]) => { const d = F.dir(x, y), q = R + h; return [d[0] * q, d[1] * q, d[2] * q]; }));
    for (let i = 0; i + 1 < P.length; i++) this.face([W[i][0], W[i][1], W[i + 1][1], W[i + 1][0]], color);
  }
  sheet(F, rows, color) { this.strip(F, rows, 0, color); }
  face([a, b, c, d], color) {
    const u = [0, 1, 2].map(k => c[k] - a[k]), v = [0, 1, 2].map(k => d[k] - b[k]); let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(k => k / l);
    const up = (n[0] * a[0] + n[1] * a[1] + n[2] * a[2]) / Math.hypot(...a), put = (Q, m) => { const s = this.pos.length / 3; for (const p of Q) { this.pos.push(...p); this.nor.push(...m); this.col.push(color.r, color.g, color.b); } this.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); };
    if (up > -0.3) put([a, b, c, d], n); if (up < 0.3) put([a, d, c, b], n.map(k => -k));
  }
  post(F, x, y, h, tall, w, color) {
    const P = [[-w, -w], [w, -w], [w, w], [-w, w]].map(([a, b]) => [0, tall].map(k => { const d = F.dir(x + a, y + b), q = R + h + k; return [d[0] * q, d[1] * q, d[2] * q]; }));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face([P[i][0], P[j][0], P[j][1], P[i][1]], color); }
  }
  rope(F, P, w, color) {
    for (const [a, b] of [[w, 0], [0, w]]) this.strip(F, P.map(([x, y, h]) => (b ? [x, y, h - b, x, y, h + b] : [x - a * 0.7, y - a * 0.7, h, x + a * 0.7, y + a * 0.7, h])), 0, color);
  }
}
