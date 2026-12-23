// Town styles: what a region builds where. Pure data, read by townplan.js.
//
// A town is split into zones by distance from its centre and by the kind of street:
//   core   the middle of a big city: tall, packed, no yards
//   high   the high street and the square: attached rows, no setback
//   res    homes: detached houses behind front yards, fences, a tree at the back
//   edge   the outskirts: cottages and farmhouses with room between them
// Each zone lists the generated buildings it may use (`pool`, model names in assets/models; 'home_*' means every
// variant of a family, tools/world/variants.py and regional.py), their scale, the gap
// between neighbours and the setback from the street (metres, [min, max]), and how often a lot gets a front fence
// (`fence`) or a yard tree (`tree`). `lamp` is the street-lamp spacing on the streets of that zone (0 = none).
//
// Landmarks are hand-made models. A style names the slots its towns keep for them (`slots` for towns, `villageSlots`
// for villages): `at` is where the slot is (head, foot, left, right: the four sides of the square, each facing it)
// and `kind` the model. A slot with no model (or a model not loaded) stays reserved as a small garden, so a landmark
// can be added later without moving anything. `w`, `d` give the slot's size when it has no model.

const Z = (pool, o) => ({ pool, scale: [0.85, 1], gap: [0.3, 1], setback: [0, 0.6], fence: 0, tree: 0, lamp: 0, ...o });

const HOMES = { scale: [0.8, 0.95], gap: [1.5, 4], setback: [2.5, 4], fence: 0.7, tree: 0.55, lamp: 0 };
const EDGE = { scale: [0.8, 0.95], gap: [6, 12], setback: [4, 8], fence: 0.35, tree: 0.75, lamp: 0 };
const HIGH = { scale: [0.85, 1], gap: [0.2, 0.8], setback: [0, 0.6], fence: 0, tree: 0.1, lamp: 20 };
const CORE = { scale: [0.9, 1.1], gap: [0.4, 1.5], setback: [0, 0.8], fence: 0, tree: 0, lamp: 20 };

// Wall tints (they multiply the kit's wall paint): soft pastels, as in docs/reference/art-target-town.png.
const PASTEL = ['#ffffff', '#ffe6d2', '#fff1c8', '#dfeeff', '#ffdcd6', '#e5f4da', '#f1e5ff', '#fff8ec'];
const WARM = ['#ffffff', '#fff4e0', '#fcecd2', '#f7f1e6', '#ffe9d6'];
const COOL = ['#ffffff', '#f2f7fc', '#edf4f7', '#f5fbf8', '#fff6eb'];

export const TOWN_STYLES = {
  // South and Latin America: the Spanish grid (damero) around a plaza with the cabildo and the church.
  sa: {
    town: 'grid', block: 40,
    zones: {
      core: Z(['flats_*', 'city_sa_apt', 'city_mod_deco'], CORE),
      high: Z(['shop_*', 'city_sa_colonial', 'city_sa_apt', 'flats_*'], HIGH),
      res: Z(['home_*', 'house', 'city_sa_colonial'], HOMES),
      edge: Z(['home_*', 'house', 'farmhouse'], EDGE),
    },
    tints: PASTEL,
    slots: [{ at: 'head', kind: 'city_sa_cabildo' }, { at: 'left', kind: 'church' }],
    villageSlots: [{ at: 'head', kind: 'church' }],
  },
  // The five big cities of South America with buildings of their own (southamerica.js, tools/world/southamerica.py). Zones beside the usual four belong to `areas` there.
  ba: { town: 'grid', block: 42,
    zones: { core: Z(['ba_block_*'], { ...CORE, scale: [0.92, 1], gap: [0.1, 0.5] }), high: Z(['ba_block_*'], { ...HIGH, scale: [0.88, 0.98] }), res: Z(['ba_block_*', 'shop_a', 'shop_d'], { ...HIGH, scale: [0.74, 0.88], tree: 0.4 }),
      edge: Z(['shop_a', 'shop_b', 'shop_d', 'ba_block_d'], { ...EDGE, scale: [0.75, 0.9], gap: [2, 6] }), boca: Z(['ba_boca_*'], { ...HIGH, scale: [0.95, 1.1], gap: [0.2, 0.9], tree: 0.12 }) },
    tints: WARM, trees: ['tree_jacaranda', 'tree_jacaranda', 'tree_oak', 'tree_jacaranda', 'tree_royal_palm'], slots: [], villageSlots: [] },
  boca: { town: 'grid', block: 34,
    zones: { core: Z(['ba_boca_*'], HIGH), high: Z(['ba_boca_*'], { ...HIGH, scale: [0.95, 1.12] }), res: Z(['ba_boca_*'], { ...HIGH, scale: [0.9, 1.08], gap: [0.3, 1.2], setback: [0.3, 1], tree: 0.3 }), edge: Z(['ba_boca_*', 'shop_*'], { ...HIGH, gap: [1, 4], tree: 0.5 }) },
    tints: PASTEL, trees: ['tree_jacaranda', 'tree_oak', 'tree_royal_palm'], slots: [], villageSlots: [] },
  rio: { town: 'grid', block: 40,
    zones: { core: Z(['rio_flat_*'], { ...CORE, gap: [0.6, 2] }), high: Z(['rio_flat_*'], { ...HIGH, scale: [0.8, 0.95], tree: 0.3 }), beach: Z(['rio_flat_*'], { ...CORE, scale: [0.95, 1.08], gap: [0.3, 1.2] }),
      res: Z(['rio_flat_a', 'rio_flat_d', 'rio_flat_f', 'sp_home_*', 'bog_cand_e'], { ...HOMES, scale: [0.75, 0.9], fence: 0.2, tree: 0.8 }), edge: Z(['sp_home_*'], { ...EDGE, gap: [3, 7] }) },
    tints: WARM, trees: ['tree_royal_palm', 'tree_palm', 'tree_oak', 'tree_royal_palm', 'tree_oak', 'tree_royal_palm', 'tree_palm', 'tree_ipe_yellow'], slots: [], villageSlots: [] },
  sp: { town: 'grid', block: 42,
    zones: { core: Z(['sp_tower_*', 'sp_low_*'], { ...CORE, scale: [0.95, 1.15], gap: [1, 3], tree: 0.3 }), high: Z(['sp_tower_a', 'sp_tower_c', 'sp_low_*'], { ...HIGH, scale: [0.85, 1], gap: [0.8, 2.4], tree: 0.3 }),
      res: Z(['sp_home_*', 'sp_low_*'], { ...HOMES, fence: 0, gap: [0.6, 2], setback: [1, 2.4], tree: 0.7 }), edge: Z(['sp_home_*'], { ...EDGE, fence: 0, gap: [2, 6] }) },
    tints: WARM, trees: ['tree_araucaria', 'tree_oak', 'tree_ipe_yellow', 'tree_oak', 'tree_palm', 'tree_ipe_pink', 'tree_rainforest', 'tree_palm'], slots: [], villageSlots: [] },
  ccs: { town: 'grid', block: 42,
    zones: { core: Z(['ccs_block_*', 'ccs_slab'], { ...CORE, gap: [1, 3], tree: 0.3 }), high: Z(['ccs_block_*', 'ccs_slab', 'ccs_colonial_*'], { ...HIGH, tree: 0.3 }), colonial: Z(['ccs_colonial_*'], { ...HIGH, scale: [0.85, 0.98], tree: 0.25 }),
      res: Z(['ccs_colonial_*', 'ccs_block_b', 'ccs_block_d'], { ...HOMES, fence: 0, gap: [0.8, 2.6], setback: [0.6, 1.6], scale: [0.78, 0.9], tree: 0.7 }), edge: Z(['ccs_colonial_*'], { ...EDGE, fence: 0, gap: [2, 6] }) },
    tints: WARM, trees: ['tree_royal_palm', 'tree_oak', 'tree_palm', 'tree_royal_palm', 'tree_oak', 'tree_rainforest', 'tree_royal_palm', 'tree_oak', 'tree_ipe_yellow'], slots: [], villageSlots: [] },
  bog: { town: 'grid', block: 40,
    zones: { core: Z(['bog_brick_*'], { ...CORE, tree: 0.2 }), high: Z(['bog_brick_*', 'bog_cand_*'], { ...HIGH, tree: 0.3 }), colonial: Z(['bog_cand_*'], { ...HIGH, scale: [0.85, 1], gap: [0, 0.4], tree: 0.2 }),
      res: Z(['bog_brick_*', 'bog_cand_*'], { ...HOMES, fence: 0, gap: [0.6, 2], setback: [0.8, 2], scale: [0.8, 0.95], tree: 0.7 }), edge: Z(['bog_cand_*', 'farmhouse'], { ...EDGE, fence: 0.2 }) },
    tints: WARM, trees: ['tree_eucalyptus', 'tree_wax_palm', 'tree_oak', 'tree_eucalyptus'], slots: [], villageSlots: [] },
  // North America and Oceania: a downtown grid with towers, houses around it.
  mod: {
    town: 'grid', block: 44,
    zones: {
      core: Z(['city_mod_glass', 'city_mod_deco', 'city_ea_block', 'flats_*'], CORE),
      high: Z(['shop_*', 'flats_*', 'city_mod_deco'], HIGH),
      res: Z(['home_*'], HOMES),
      edge: Z(['home_*', 'farmhouse'], EDGE),
    },
    tints: COOL,
    slots: [{ at: 'head', kind: 'city_mod_spire' }, { at: 'left', kind: 'church' }],
    villageSlots: [{ at: 'head', kind: 'church' }],
  },
  // Europe: small blocks, gabled and mansard rows, a clock tower on the market square.
  eu: {
    town: 'grid', block: 32,
    zones: {
      core: Z(['city_eu_mansard', 'city_eu_gable', 'flats_*', 'shop_*'], CORE),
      high: Z(['city_eu_gable', 'city_eu_mansard', 'shop_*'], HIGH),
      res: Z(['home_*', 'city_eu_gable'], HOMES),
      edge: Z(['home_*', 'farmhouse'], EDGE),
    },
    tints: ['#ffffff', '#fff7e8', '#f2f4f8', '#ffede6', '#fbeedd'],
    slots: [{ at: 'head', kind: 'city_eu_clock' }, { at: 'left', kind: 'church' }],
    villageSlots: [{ at: 'head', kind: 'church' }],
  },
  // East and South-East Asia.
  ea: {
    town: 'grid', block: 34,
    zones: {
      core: Z(['ea_flats_*', 'city_ea_block', 'city_mod_glass'], CORE),
      high: Z(['ea_shop_*', 'city_ea_block', 'city_ea_machiya'], HIGH),
      res: Z(['ea_home_*', 'city_ea_machiya'], { ...HOMES, fence: 0.3 }),
      edge: Z(['ea_home_*', 'farmhouse'], EDGE),
    },
    tints: COOL,
    slots: [{ at: 'head', kind: 'city_ea_pagoda' }],
    villageSlots: [{ at: 'head', kind: 'city_ea_pagoda', scale: 0.72 }],
  },
  // Desert lands, the Middle East and North Africa: close-packed adobe, a mosque on the square.
  dm: {
    town: 'grid', block: 34,
    zones: {
      core: Z(['dm_flats_*', 'city_mod_glass', 'dm_shop_*'], CORE),
      high: Z(['dm_shop_*', 'city_dm_adobe', 'dm_flats_*'], { ...HIGH, gap: [0.2, 0.5] }),
      res: Z(['dm_home_*', 'city_dm_adobe'], { ...HOMES, gap: [0.5, 2], setback: [0.5, 1.5], fence: 0, tree: 0.3 }),
      edge: Z(['dm_home_*'], { ...EDGE, fence: 0 }),
    },
    tints: WARM,
    slots: [{ at: 'head', kind: 'city_dm_mosque' }],
    villageSlots: [{ at: 'head', kind: 'city_dm_mosque', scale: 0.72 }],
  },
  // India and its neighbours: painted houses with flat roofs, a stepped temple tower or a white dome on the square.
  in: {
    town: 'grid', block: 34,
    zones: {
      core: Z(['dm_flats_*', 'city_mod_deco', 'house_in', 'shop_*'], CORE),
      high: Z(['house_in', 'dm_shop_*', 'shop_*'], HIGH),
      res: Z(['house_in', 'dm_home_*', 'house_in'], { ...HOMES, gap: [1, 3], setback: [1, 2.5], fence: 0.15 }),
      edge: Z(['house_in', 'dm_home_*'], { ...EDGE, fence: 0.15 }),
    },
    tints: ['#ffffff', '#ffd9c2', '#ffeaa8', '#cfe6ff', '#ffc9cf', '#d6f0cf', '#e9d6ff', '#c9f0ea'],
    slots: [{ at: 'head', kind: 'temple_in' }, { at: 'left', kind: 'stupa_white', scale: 0.7 }],
    villageSlots: [{ at: 'head', kind: 'temple_in', scale: 0.62 }],
  },
  // Southeast Asia: shop-houses in the middle, houses on stilts round them, a golden stupa on the square.
  se: {
    town: 'grid', block: 34,
    zones: {
      core: Z(['city_mod_glass', 'flats_*', 'ea_flats_*'], CORE),
      high: Z(['shop_*', 'ea_shop_*', 'city_sa_colonial'], HIGH),
      res: Z(['stilt_house', 'home_*', 'stilt_house'], { ...HOMES, fence: 0.2, tree: 0.7 }),
      edge: Z(['stilt_house'], { ...EDGE, fence: 0, tree: 0.9 }),
    },
    tints: PASTEL,
    slots: [{ at: 'head', kind: 'stupa_gold', scale: 0.95 }],
    villageSlots: [{ at: 'head', kind: 'stupa_gold', scale: 0.6 }],
  },
  // Siberia and the north of Kazakhstan: log houses with painted windows.
  si: {
    town: 'grid', block: 40,
    zones: {
      core: Z(['flats_*', 'city_eu_mansard'], CORE),
      high: Z(['shop_*', 'flats_*', 'izba'], HIGH),
      res: Z(['izba', 'home_*', 'izba'], HOMES),
      edge: Z(['izba'], EDGE),
    },
    tints: ['#ffffff', '#ffe9cf', '#dff0e0', '#dcebfa', '#fff3cf'],
    slots: [{ at: 'head', kind: 'church' }, { at: 'left', kind: 'city_eu_clock' }],
    villageSlots: [{ at: 'head', kind: 'church' }],
  },
  // Mongolia: yurts round a few streets.
  mn: {
    town: 'grid', block: 36,
    zones: {
      core: Z(['flats_*', 'city_mod_deco'], CORE),
      high: Z(['shop_*', 'flats_*'], HIGH),
      res: Z(['yurt', 'home_*', 'yurt'], { ...HOMES, tree: 0.1 }),
      edge: Z(['yurt'], { ...EDGE, tree: 0.05 }),
    },
    tints: COOL,
    slots: [{ at: 'head', kind: 'stupa_white', scale: 0.8 }],
    villageSlots: [{ at: 'head', kind: 'stupa_white', scale: 0.5 }],
  },
  // Tibet, Bhutan and Ladakh: white houses that lean in, prayer flags, a white stupa.
  ti: {
    town: 'grid', block: 32,
    zones: {
      core: Z(['house_ti'], { ...CORE, scale: [0.95, 1.15] }),
      high: Z(['house_ti'], HIGH),
      res: Z(['house_ti'], { ...HOMES, gap: [1, 3], setback: [1, 2], fence: 0.2, tree: 0.2 }),
      edge: Z(['house_ti'], { ...EDGE, tree: 0.2 }),
    },
    tints: ['#ffffff'],
    slots: [{ at: 'head', kind: 'stupa_white', scale: 0.8 }],
    villageSlots: [{ at: 'head', kind: 'stupa_white', scale: 0.55 }],
  },
  // The Mediterranean: white houses close together.
  med: {
    town: 'grid', block: 32,
    zones: {
      core: Z(['city_dm_greek', 'city_eu_mansard', 'city_sa_colonial'], CORE),
      high: Z(['city_dm_greek', 'city_sa_colonial', 'shop_*'], HIGH),
      res: Z(['city_dm_greek', 'home_*'], { ...HOMES, gap: [1, 3] }),
      edge: Z(['city_dm_greek', 'home_*'], EDGE),
    },
    tints: ['#ffffff', '#f5faff', '#fff8ec', '#eef6ff'],
    slots: [{ at: 'head', kind: 'church' }, { at: 'left', kind: 'city_eu_clock' }],
    villageSlots: [{ at: 'head', kind: 'church' }],
  },
};

// Which style a place uses (the same map decor.js has always used).
export function styleAt(lat, lon) {
  if (lon > 60 && lat > 49.8 || (lon > 131 && lat > 45.6)) return 'si';
  if (lat > 41.6 && lat < 52 && lon > 88 && lon < 119 && !(lat < 43 && lon > 106)) return 'mn';
  if (lat > 27.4 && lat < 37 && lon > 77.5 && lon < 101 && lat > 28.6 + Math.max(0, 81 - lon) * 0.9 - (lon > 88.8 && lon < 92 ? 1.6 : 0)) return 'ti';
  if (lat > 5 && lat < 32.8 && lon > 71.4 && lon < 92.6) return 'in';
  if (lat > -11.5 && lat < 21.4 && lon > 92.6 && lon < 141 && !(lat > 16 && lon > 103.6)) return 'se';
  if (lat > 12 && lat < 46 && lon > 44 && lon < 72) return 'dm';
  if (lat > 10 && lat < 52 && lon > 95 && lon < 154) return 'ea';
  if (lat > 33 && lat < 42 && lon > 8 && lon < 34) return 'med';
  if (lat > 12 && lat < 38 && lon > -18 && lon < 62) return 'dm';
  if (lat >= 41 && lat < 69 && lon > -12 && lon < 50) return 'eu';
  if ((lat > 23 && lon < -55) || (lat < -11 && lon > 110)) return 'mod';
  return 'sa';
}

// Yard and square trees by climate.
export function treesAt(lat, style) {
  const a = Math.abs(lat);
  if (TOWN_STYLES[style]?.trees) return TOWN_STYLES[style].trees;
  if (style === 'ea') return ['tree_sakura', 'tree_oak'];
  if (style === 'in') return ['tree_palm', 'tree_banyan', 'tree_rainforest'];
  if (style === 'mn' || style === 'ti') return ['tree_poplar', 'tree_birch'];
  if (style === 'med') return ['tree_cypress', 'tree_oak'];
  if (a < 26) return ['tree_palm', 'tree_rainforest'];
  if (style === 'dm') return ['tree_palm', 'tree_acacia'];
  if (a > 50) return ['tree_pine', 'tree_birch'];
  return ['tree_oak', 'tree_birch', 'tree_oak'];
}
