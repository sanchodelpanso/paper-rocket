// Leafy trees. Any kit tree is turned into painted foliage by itself: its foliage (vertex alpha 1, the tinted part) stays as
// a smaller dark core, and leaf clumps are scattered over its surface. Each clump is a flat card that always faces the camera
// and takes one tone from the side of the crown it sits on, so crowns read as a few masses of light and shade with a
// scalloped edge. The four corners of a card share one position, so in the sun's shadow pass (which knows nothing of cards)
// they fold away and the core casts the shadow.
//
// A tree has up to three versions (view/reach.js says from where on). All of them carry the same clumps, only fewer of them: before the lighter version takes over,
// the clumps it lacks have shrunk away and the others have grown to cover the crown (cardGrows), so a tree never changes at a stroke.
import * as THREE from 'three';
import { rng } from '../view/toy.js';
import { LOD_TREE, LOD_FAR, BLEND } from '../view/reach.js';

// cards: how many in the full tree / in its light version. size: clump size against the crown's radius. cell: 3 = conifer needles, else leaves.
// up: how much clumps lean toward the sky's light. core: how far the solid crown shrinks.
const KINDS = {
  tree_oak: { cards: [46, 13], size: 0.50 }, tree_birch: { cards: [38, 11], size: 0.46 }, tree_sakura: { cards: [44, 13], size: 0.48 },
  tree_rainforest: { cards: [50, 14], size: 0.46 }, tree_acacia: { cards: [40, 12], size: 0.42 }, tree_cypress: { cards: [40, 12], size: 0.52, tall: true },
  tree_pine: { cards: [56, 15], size: 0.46, tall: true, cell: 3 }, tree_pine_snow: { cards: [56, 15], size: 0.46, tall: true, cell: 3 },
  tree_jungle: { cards: [50, 14], size: 0.46 }, tree_jungle_tall: { cards: [46, 13], size: 0.46 },
  tree_bush_rock: { cards: [22, 8], size: 0.52 },
  tree_umbrella: { cards: [44, 13], size: 0.42 }, tree_olive: { cards: [38, 11], size: 0.46 }, tree_poplar: { cards: [40, 12], size: 0.56, tall: true },
  tree_jacaranda: { cards: [46, 14], size: 0.44 }, tree_ipe_yellow: { cards: [46, 14], size: 0.44 }, tree_ipe_pink: { cards: [46, 14], size: 0.44 }, tree_araucaria: { cards: [40, 12], size: 0.3, cell: 3 }, tree_eucalyptus: { cards: [38, 12], size: 0.42 },
  tree_bamboo: { cards: [44, 13], size: 0.42 }, tree_red_pine: { cards: [46, 14], size: 0.36, cell: 3 }, tree_banyan: { cards: [54, 15], size: 0.42 },
};
export const isLeafy = name => name in KINDS;
const TOP = 5;   // clumps of the farthest version
// How big a clump is drawn d metres away. rank 2: only in the full tree · 1: in the light one too · 0: in all three · 3: in both versions of a kind that has only two.
const f1 = x => x.toFixed(1);
export const CARD_GLSL = /* glsl */`
  float cardGrows(float rank, float d) {
    float a = smoothstep(${f1(LOD_TREE * 0.5)}, ${f1(LOD_TREE * BLEND)}, d), b = smoothstep(${f1(LOD_FAR * 0.55)}, ${f1(LOD_FAR * BLEND)}, d), k = mix(1.0, 1.32, a);
    return rank > 2.5 ? k : rank > 1.5 ? 1.0 - a : rank > 0.5 ? k * (1.0 - b) : mix(k, 2.05, b);
  }`;

// The painted twins of one tree's models: [full, light, far], null where there is no such model.
export function leafyTree(name, geo, lo, far) {
  const cards = clumps(geo, name, !!far); if (!cards) return [null, null, null];
  return [leafy(geo, name, cards), lo && leafy(lo, name, cards.filter(c => c.rank !== 2)), far && leafy(far, name, cards.filter(c => c.rank === 0))];
}

const plain = src => (src.index ? src.toNonIndexed() : src);
// Which way a point of the crown faces: out from the middle of a round crown, out from the stem of a tall one.
const faces = (K, { mid, half }) => (p, out) => (K.tall ? out.set((p.x - mid.x) / half.x, 0.35, (p.z - mid.z) / half.z) : out.set((p.x - mid.x) / half.x, (p.y - mid.y) / half.y + 0.12, (p.z - mid.z) / half.z)).normalize();

// The foliage of a model: its triangles with the area up to each of them, its middle and half sizes.
function leafOf(g) {
  const P = g.attributes.position, C = g.attributes.color, leaf = i => C.getW(i) > 0.75, tris = [], box = new THREE.Box3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let area = 0;
  for (let i = 0; i < P.count; i += 3) if (leaf(i) && leaf(i + 1) && leaf(i + 2)) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    area += b.sub(a).cross(c.sub(a)).length() / 2; tris.push([i, area]);
  }
  if (!tris.length) return null;
  const mid = box.getCenter(new THREE.Vector3()), half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  return { leaf, tris, area, box, mid, half, rad: Math.max(half.x, half.z) };
}

// The leaf clumps of a tree, scattered over the foliage of its full model.
function clumps(src, name, three) {
  const K = KINDS[name]; if (!K || !src.attributes.color || src.attributes.color.itemSize < 4) return null;
  const g = plain(src), S = leafOf(g); if (!S) return null;
  const P = g.attributes.position, C = g.attributes.color, r = rng(name.length * 97 + 1), { tris, area, box, rad } = S, facing = faces(K, S), n = K.cards[0], list = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let k = 0; k < n; k++) {
    // Evenly over the surface: one card per equal share of its area.
    const at = (k + r()) / n * area; let lo = 0, hi = tris.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (tris[m][1] < at) lo = m + 1; else hi = m; }
    const i = tris[lo][0]; let s = r(), t = r(); if (s + t > 1) { s = 1 - s; t = 1 - t; }
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
    const v = a.clone().multiplyScalar(1 - s - t).addScaledVector(b, s).addScaledVector(c, t), f = facing(v, new THREE.Vector3()), level = (v.y - box.min.y) / (box.max.y - box.min.y || 1);
    let size = rad * K.size * (0.78 + 0.5 * r()); if (K.tall) size *= 1.15 - 0.55 * level;
    v.addScaledVector(f, -size * 0.22);
    const col = [0, 1, 2].map(j => (C.array ? (C.getComponent(i, j) + C.getComponent(i + 1, j) + C.getComponent(i + 2, j)) / 3 : 1));
    const cell = K.cell ?? Math.floor(r() * 3), turn = K.cell === 3 ? 8 : 8 + Math.round((r() - 0.5) * 5);   // sixteenths of a turn: 8 is upright, so the light tops of the leaves stay on top
    list.push({ v, f, size, col, id: cell + turn * 4 + 1, rank: 2 });
  }
  // The clumps the lighter versions keep: the top one, then always the one farthest from those already kept.
  const kept = [], rest = new Set(list);
  while (kept.length < Math.min(n, K.cards[1])) {
    let best = null, most = -Infinity;
    for (const q of rest) { const d = kept.length ? Math.min(...kept.map(o => o.v.distanceTo(q.v))) : q.v.y; if (d > most) { most = d; best = q; } }
    best.rank = !three ? 3 : kept.length < TOP ? 0 : 1; kept.push(best); rest.delete(best);
  }
  return list;
}

// One version: the model with its foliage drawn in to a core, and the clumps.
function leafy(src, name, cards) {
  const K = KINDS[name], g = plain(src), S = leafOf(g); if (!S) return null;
  const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, n = P.count, { leaf, rad } = S, facing = faces(K, S);
  const V = n + cards.length * 4, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), col = new Float32Array(V * 4), card = new Float32Array(V * 4), idx = [], v = new THREE.Vector3(), q = new THREE.Vector3(), out = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i); q.fromBufferAttribute(N, i);
    if (leaf(i)) { v.addScaledVector(q, -rad * (K.tall ? 0.10 : 0.17)); if (!K.tall) q.lerp(facing(v, out), 0.6).normalize(); }
    v.toArray(pos, 3 * i); q.toArray(nor, 3 * i); col.set([C.getX(i), C.getY(i), C.getZ(i), C.getW(i)], 4 * i); idx.push(i);
  }
  cards.forEach((c, k) => {
    const o = n + 4 * k;
    for (let j = 0; j < 4; j++) {
      c.v.toArray(pos, 3 * (o + j)); c.f.toArray(nor, 3 * (o + j)); col.set([...c.col, 1], 4 * (o + j));
      card.set([j === 1 || j === 2 ? 1 : -1, j > 1 ? 1 : -1, c.size, c.id + 256 * c.rank], 4 * (o + j));
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.BufferAttribute(col, 4)); G.setAttribute('aCard', new THREE.BufferAttribute(card, 4));
  G.setIndex(idx); G.computeBoundingSphere(); G.boundingSphere.radius += rad * K.size * 2; G.computeBoundingBox();
  return G;
}
