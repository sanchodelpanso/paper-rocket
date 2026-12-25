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
//
// `trees`: the kinds along the streets and in the gardens. `rows` 0…1: how many of the street trees of a hand-made city stand (1).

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
  // Eight cities built by hand (sim/places/citiesa.js). Their zones are named there (`zone`), their streets are drawn there. A zone may have tints of its own.
  ssa: { town: 'grid', block: 34, rows: 0.3,
    zones: { row: Z(['ssa_house_*'], { ...HIGH, scale: [0.92, 1.04], gap: [0, 0.15], setback: [0, 0.3], tree: 0.04, lamp: 24 }), high: Z(['ssa_house_*'], { ...HIGH, scale: [0.9, 1], gap: [0, 0.2], setback: [0, 0.4], tree: 0.08, lamp: 22 }),
      port: Z(['city_sa_colonial', 'sp_low_a', 'sp_low_b', 'city_sa_colonial', 'ssa_house_c'], { ...HIGH, scale: [0.95, 1.12], gap: [0.8, 2.5], tree: 0.4, tints: ['#ffd98a', '#f2a468', '#ffe9b0', '#cfd6f2', '#f5b888'] }),
      garden: Z(['sp_home_*', 'home_a', 'ssa_house_c', 'sp_home_*'], { ...HOMES, fence: 0.1, gap: [1.2, 4], setback: [1, 2.6], tree: 0.95 }) },
    tints: ['#ffb3a6', '#a6dcc0', '#ffdc7c', '#a8caf4', '#ffffff', '#f7a27e', '#d2b4ec', '#f7ca62'], trees: ['tree_palm', 'tree_oak', 'tree_oak', 'tree_rainforest'], slots: [], villageSlots: [] },
  scl: { town: 'grid', block: 44, rows: 0.4,
    zones: { high: Z(['scl_casona', 'scl_casona', 'ccs_colonial_*', 'scl_casona'], { ...HIGH, scale: [0.86, 1], gap: [0, 0.4], setback: [0, 0.3], tree: 0.3, tints: ['#ffd9b0', '#f7c9b0', '#ffe8c4', '#e8d0d0', '#fff3e0'] }), flats: Z(['sp_low_*', 'ccs_colonial_*', 'sp_low_*', 'ccs_block_b'], { ...HIGH, scale: [0.72, 0.88], gap: [0.6, 2.4], tree: 0.5 }),
      glass: Z(['scl_tower_a', 'scl_tower_c', 'scl_tower_b', 'scl_tower_a', 'sp_low_b'], { ...CORE, scale: [0.72, 0.98], gap: [2.5, 6], setback: [1, 3], tree: 0.7 }) },
    tints: WARM, trees: ['tree_oak', 'tree_palm', 'tree_oak', 'tree_poplar'], slots: [], villageSlots: [] },
  lim: { town: 'grid', block: 40, rows: 0.4,
    zones: { old: Z(['lim_house_*'], { ...HIGH, scale: [1.2, 1.4], gap: [0, 0.3], setback: [0, 0.4], tree: 0.06, tints: ['#ffd24a', '#ffcb40', '#ffe08a', '#f3d9a8', '#ffd24a'] }), tower: Z(['lim_tower_a', 'lim_tower_b', 'lim_tower_a', 'sp_low_b'], { ...CORE, scale: [0.68, 0.86], gap: [1.4, 4], setback: [0.5, 2], tree: 0.4, tints: ['#ffffff', '#f4f7fa', '#fbe9dc', '#ffffff'] }),
      mixed: Z(['lim_house_c', 'lim_house_a', 'sp_low_a', 'lim_house_d', 'lim_house_b'], { ...HIGH, scale: [0.78, 0.96], gap: [0, 0.6], tree: 0.1, tints: ['#ffc9b4', '#bfe2e0', '#ffffff', '#f7a98e', '#ffe0a0', '#d8d0ee', '#f6d9b8'] }) },
    tints: WARM, trees: ['tree_palm', 'tree_oak', 'tree_palm'], slots: [], villageSlots: [] },
  bsb: { town: 'grid', block: 60, rows: 0.35, zones: { none: Z([], { scale: [1, 1] }), res: Z([], { scale: [1, 1] }) }, tints: WARM, trees: ['tree_oak', 'tree_oak', 'tree_palm'], slots: [], villageSlots: [] },
  // Havana's arcades, New Orleans' iron balconies and shotgun houses, Mexico City's courtyards (places/nasouth.js)
  hav: { town: 'grid', block: 34, rows: 0.15, zones: { old: Z(['hav_arcade_*'], { ...HIGH, scale: [0.95, 1.08], gap: [0, 0.12], setback: [0, 0.2], tree: 0.05, lamp: 0 }) }, tints: ['#ffffff', '#fff1c8', '#ffe0d2', '#e2f0e8', '#dfeeff'], trees: ['tree_royal_palm', 'tree_oak'], slots: [], villageSlots: [] },
  nol: { town: 'grid', block: 34, rows: 0.15, zones: { old: Z(['nol_house_*'], { ...HIGH, scale: [0.92, 1.05], gap: [0, 0.15], setback: [0, 0.2], tree: 0.08, lamp: 30 }), mix: Z(['nol_house_*', 'nol_shotgun_*'], { ...HIGH, scale: [0.9, 1.02], gap: [0.3, 1], setback: [0, 1], tree: 0.3, lamp: 0 }), shot: Z(['nol_shotgun_a', 'nol_shotgun_b', 'nol_shotgun_a', 'nol_mansion'], { ...HOMES, scale: [0.95, 1.08], gap: [1.2, 2.6], setback: [1.5, 3], tree: 0.5, tints: PASTEL }) }, tints: WARM, trees: ['tree_oak', 'tree_oak_moss'], slots: [], villageSlots: [] },
  mexc: { town: 'grid', block: 34, rows: 0.15, zones: { old: Z(['mex_house_b', 'mex_house_d', 'mex_house_e', 'mex_house_c', 'mex_house_d', 'mex_house_e', 'mex_house_b', 'mex_house_a'], { ...HIGH, scale: [0.92, 1.1], gap: [0, 0.12], setback: [0, 0.2], tree: 0.06, lamp: 0 }), pale: Z(['mex_house_e', 'mex_house_c', 'mex_house_d', 'mex_house_b'], { ...HIGH, scale: [0.72, 0.9], gap: [0.1, 0.6], setback: [0, 0.5], tree: 0.08, lamp: 0, tints: WARM }), vil: Z(['city_sa_colonial', 'ccs_colonial_a', 'mex_house_e', 'ccs_colonial_c', 'mex_house_b', 'city_sa_colonial'], { ...HOMES, scale: [0.66, 0.84], gap: [0.6, 2.4], setback: [0.4, 1.6], fence: 0, tree: 0.5 }) }, tints: PASTEL, trees: ['tree_jacaranda', 'tree_oak'], slots: [], villageSlots: [] },
  mvd: { town: 'grid', block: 42, rows: 0.45,
    zones: { low: Z(['sp_low_a', 'city_sa_colonial', 'ba_boca_a', 'sp_low_c', 'sp_low_a', 'shop_d'], { ...HIGH, scale: [0.86, 1], gap: [0, 0.4], tree: 0.12, tints: ['#f3c9b0', '#ffe9c8', '#f0b8a4', '#fff6e6', '#dfe6e2', '#f7dcae'] }), deco: Z(['mvd_deco_*'], { ...CORE, scale: [0.78, 0.94], gap: [0.8, 3], tree: 0.4 }),
      tower: Z(['mvd_deco_*', 'sp_low_b', 'ba_block_*', 'mvd_deco_b'], { ...CORE, scale: [0.74, 0.96], gap: [0.6, 2.6], tree: 0.3 }), mix: Z(['mvd_deco_a', 'sp_low_*', 'city_sa_colonial', 'shop_*'], { ...HIGH, scale: [0.76, 0.92], gap: [0.8, 3], tree: 0.6 }),
      garden: Z(['home_*', 'sp_low_a', 'home_*', 'sp_home_*'], { ...HOMES, fence: 0.2, scale: [0.85, 1], gap: [1.5, 4], setback: [1.4, 3], tree: 0.95 }) },
    tints: ['#ffffff', '#fff1dc', '#f6e2c6', '#eef1f2', '#ffe6d6'], trees: ['tree_oak', 'tree_palm', 'tree_oak'], slots: [], villageSlots: [] },
  cor: { town: 'grid', block: 42, rows: 0.15,
    zones: { old: Z(['scl_casona', 'ccs_colonial_*', 'city_sa_colonial', 'scl_casona'], { ...HIGH, scale: [0.82, 0.98], gap: [0.2, 1], tree: 0.2, tints: ['#ffffff', '#fff6e4', '#ffe9cc', '#fffaf0'] }), mix: Z(['flats_*', 'home_*', 'sp_low_*', 'home_*'], { ...HIGH, scale: [0.72, 0.9], gap: [1.2, 4], setback: [0.6, 2.4], tree: 0.12 }),
      edge: Z(['home_*'], { ...EDGE, fence: 0.3, scale: [0.85, 1], gap: [3, 7], setback: [2, 4], tree: 0.2 }) },
    tints: PASTEL, trees: ['tree_oak'], slots: [], villageSlots: [] },
  mao: { town: 'grid', block: 40, rows: 0.3,
    zones: { high: Z(['city_sa_colonial', 'sp_low_a', 'ssa_house_c', 'sp_low_c', 'ssa_house_a'], { ...HIGH, scale: [0.9, 1.04], gap: [0, 0.5], tree: 0.2 }), res: Z(['sp_low_a', 'city_sa_colonial', 'ssa_house_b', 'sp_low_c', 'sp_home_*', 'ssa_house_d'], { ...HIGH, scale: [0.88, 1.02], gap: [0.3, 1.6], setback: [0.3, 1.2], tree: 0.2, tints: ['#fff3d6', '#f7dcae', '#ffffff', '#cfe6dc', '#f3cfc0', '#e8e0c8', '#d6e2f0'] }), edge: Z(['sp_home_*', 'home_*'], { ...EDGE, fence: 0, gap: [1.5, 5], setback: [1, 3], tree: 0.4 }) },
    tints: ['#ffe9b8', '#ffd2c4', '#fff6e2', '#cfe6dc', '#f7dca8', '#ffe2d0'], trees: ['tree_oak', 'tree_palm', 'tree_oak', 'tree_rainforest'], slots: [], villageSlots: [] },
  // Cities on the west coast of North America at places built by hand (sim/places/nawest.js).
  lax: { town: 'grid', block: 40, rows: 0.9,
    zones: { villa: Z(['lax_house_*'], { ...HOMES, fence: 0, scale: [0.84, 0.98], gap: [1.2, 3], setback: [1.4, 2.6], tree: 0.7 }), low: Z(['lax_house_*', 'sp_low_a', 'lax_house_b'], { ...HOMES, fence: 0, scale: [0.84, 0.98], gap: [1.6, 4], setback: [1.2, 2.6], tree: 0.6 }), shops: Z(['shop_*', 'sp_low_*', 'lax_house_d'], { ...HIGH, scale: [0.84, 0.98], gap: [0.4, 2], tree: 0.2 }),
      mid: Z(['flats_*', 'sp_low_*', 'shop_*', 'flats_*', 'city_mod_deco'], { ...HIGH, scale: [0.8, 1], gap: [0.8, 3], tree: 0.3 }) },
    tints: ['#ffffff', '#fff6e6', '#ffeeda', '#f4f6f4', '#ffe9d2'], trees: ['tree_fan_palm', 'tree_orange', 'tree_fan_palm', 'tree_oak', 'tree_fan_palm'], slots: [], villageSlots: [] },
  sea: { town: 'grid', block: 36, rows: 0.7,
    zones: { tower: Z(['sea_tower_*', 'city_mod_glass', 'van_tower_c', 'city_mod_deco', 'sfo_tower_c'], { ...CORE, scale: [0.78, 1], gap: [1, 3], tree: 0.2 }), mid: Z(['flats_*', 'sp_low_*', 'shop_*'], { ...HIGH, scale: [0.82, 0.98], gap: [0.6, 2.4], tree: 0.4 }), home: Z(['home_*', 'flats_a', 'home_*'], { ...HOMES, fence: 0.1, scale: [0.82, 0.96], gap: [1.4, 4], setback: [1.2, 3], tree: 0.9 }) },
    tints: ['#ffffff', '#f3dcc8', '#e8eef0', '#f6cdb8', '#dfe8da'], trees: ['tree_oak', 'tree_fir', 'tree_oak'], slots: [], villageSlots: [] },
  van: { town: 'grid', block: 36, rows: 0.7,
    zones: { glass: Z(['van_tower_*', 'van_tower_*', 'flats_*'], { ...CORE, scale: [0.84, 1], gap: [2, 5], tree: 0.6 }), mid: Z(['flats_*', 'sp_low_*', 'van_tower_d', 'shop_*'], { ...HIGH, scale: [0.82, 0.98], gap: [0.8, 3], tree: 0.5 }), home: Z(['home_*'], { ...HOMES, fence: 0.1, scale: [0.82, 0.96], gap: [1.4, 4], setback: [1.2, 3], tree: 0.9 }) },
    tints: ['#ffffff', '#eef4f4', '#f3e4d6', '#e4ecea', '#f6d8c8'], trees: ['tree_oak', 'tree_birch', 'tree_oak'], slots: [], villageSlots: [] },
  // Towns of South America at places built by hand (sim/places/citiesb.js).
  cus: { town: 'grid', block: 34, rows: 0,
    zones: { core: Z(['cus_house_*'], { ...CORE, scale: [0.92, 1.05], gap: [0, 0.3], setback: [0.1, 0.4], tree: 0.04 }), high: Z(['cus_house_*'], { ...HIGH, scale: [0.85, 1], gap: [0, 0.6], setback: [0.1, 0.5], tree: 0.06 }),
      res: Z(['cus_house_*'], { ...HOMES, fence: 0, scale: [0.78, 0.95], gap: [0.2, 1.4], setback: [0.3, 1], tree: 0.12 }), edge: Z(['cus_house_*'], { ...EDGE, fence: 0, scale: [0.72, 0.9], gap: [1, 4] }) },
    tints: WARM, trees: ['tree_oak', 'tree_oak', 'tree_shrub'], slots: [], villageSlots: [] },
  lpb: { town: 'grid', block: 30, rows: 0.15,
    zones: { core: Z(['lpb_brick_*', 'bog_brick_a', 'ccs_block_b', 'lpb_cholet_*'], { ...CORE, scale: [0.85, 1.05], gap: [0.2, 1], setback: [0.2, 0.8], tree: 0.05 }), high: Z(['lpb_brick_*', 'lpb_cholet_b'], { ...HIGH, scale: [0.85, 1.05], gap: [0.2, 1.2], tree: 0.05 }),
      res: Z(['lpb_brick_*'], { ...HOMES, fence: 0, gap: [0.3, 1.5], setback: [0.3, 1], scale: [0.85, 1], tree: 0.1 }), edge: Z(['lpb_brick_*'], { ...EDGE, fence: 0, gap: [0.5, 3] }) },
    tints: WARM, trees: ['tree_oak', 'tree_shrub'], slots: [], villageSlots: [] },
  pam: { town: 'grid', block: 40, rows: 0.12,
    zones: { core: Z(['pam_house_*'], { ...CORE, scale: [1.1, 1.25], gap: [0, 0.8], setback: [0.2, 0.8], tree: 0.12 }), high: Z(['pam_house_*'], { ...HIGH, scale: [1.05, 1.2], gap: [0.2, 1.6], setback: [0.3, 1], tree: 0.15 }),
      res: Z(['pam_house_*'], { ...HOMES, fence: 0.3, gap: [1, 4], setback: [0.6, 2], scale: [1, 1.15], tree: 0.3 }), edge: Z(['pam_house_*'], { ...EDGE, fence: 0.7, gap: [4, 10] }) },
    tints: ['#fbf8f0', '#c8795a', '#f4ead8', '#fbf8f0', '#e6cfa6', '#fbf8f0', '#cf8462', '#f1e6cf'], trees: ['tree_oak', 'tree_poplar', 'tree_shrub', 'tree_oak'], slots: [], villageSlots: [] },
  pat: { town: 'grid', block: 44, rows: 0.2,
    zones: { core: Z(['pat_house_*'], { ...HOMES, scale: [0.92, 1.05], gap: [1, 4], setback: [1, 2.4], fence: 0.3, tree: 0.4 }), high: Z(['pat_house_*'], { ...HOMES, scale: [0.9, 1.05], gap: [2, 6], setback: [1.4, 3], fence: 0.6, tree: 0.5 }),
      res: Z(['pat_house_*'], { ...HOMES, scale: [0.9, 1.05], gap: [3, 8], setback: [1.6, 3.4], fence: 0.7, tree: 0.6 }), edge: Z(['pat_house_*'], { ...EDGE, gap: [6, 14], fence: 0.6 }) },
    tints: ['#d9483a', '#f0c24a', '#7fb07a', '#f2ead6', '#5f8fb8', '#e08a3c', '#8fc0c8', '#c8584a', '#f4d98a'], trees: ['tree_poplar', 'tree_oak', 'tree_poplar', 'tree_pine', 'tree_poplar', 'tree_birch'], slots: [], villageSlots: [] },
  // Cities of North America's north-east built by hand (sim/places/naeast.js). Their streets are drawn there, `zone` there names the zones.
  nyc: { town: 'grid', block: 34, rows: 0.6,
    zones: { tower: Z(['nyc_tower_a', 'nyc_tower_c', 'nyc_tower_b', 'nyc_tower_e', 'nyc_tower_a', 'nyc_tower_d'], { ...CORE, scale: [0.84, 1], gap: [0.8, 2.4], setback: [0.2, 1] }), mix: Z(['nyc_brown_*', 'nyc_tower_a', 'nyc_brown_*', 'nyc_tower_b'], { ...HIGH, scale: [0.82, 1], gap: [0.1, 0.8], tree: 0.1 }),
      brown: Z(['nyc_brown_*'], { ...HIGH, scale: [0.9, 1], gap: [0, 0.1], setback: [0.2, 0.4], tree: 0.25 }) },
    tints: ['#ffffff'], trees: ['tree_oak', 'tree_oak', 'tree_maple'], slots: [], villageSlots: [] },
  bos: { town: 'grid', block: 32, rows: 0.4,
    zones: { row: Z(['bos_row_*'], { ...HIGH, scale: [0.9, 1], gap: [0, 0.1], setback: [0.2, 0.4], tree: 0.3 }), mix: Z(['bos_row_*', 'flats_*', 'bos_row_*'], { ...HIGH, scale: [0.85, 1], gap: [0.4, 2], tree: 0.7, tints: ['#e0a48c', '#f0dcc0', '#d8b8a0'] }),
      tower: Z(['nyc_tower_b', 'nyc_tower_c', 'sp_low_b', 'nyc_tower_a', 'flats_*'], { ...CORE, scale: [0.72, 0.95], gap: [1, 3], tree: 0.4, tints: ['#e8d8c0', '#dfe6ea', '#e2b8a0'] }) },
    tints: ['#ffffff'], trees: ['tree_maple', 'tree_oak', 'tree_maple'], slots: [], villageSlots: [] },
  was: { town: 'grid', block: 40, rows: 0.7,
    zones: { row: Z(['was_row_*'], { ...HIGH, scale: [0.88, 0.98], gap: [0, 0.1], setback: [0.4, 0.8], tree: 0.4 }), office: Z(['sp_low_b', 'flats_*', 'mvd_deco_a', 'flats_*', 'sp_low_b', 'nyc_tower_b'], { ...HIGH, scale: [0.78, 0.98], gap: [0.2, 1.2], setback: [0.3, 0.8], tree: 0.3, tints: ['#f3e2c4', '#fff6e6', '#e9c9ae', '#f0d8b8', '#e6b89c', '#f6e8d2'] }),
      garden: Z(['home_*', 'was_row_b'], { ...HOMES, fence: 0.2, scale: [0.8, 0.95], tree: 0.95 }) },
    tints: WARM, trees: ['tree_oak'], slots: [], villageSlots: [] },
  chg: { town: 'grid', block: 36, rows: 0.6,
    zones: { tower: Z(['chi_tower_a', 'chi_tower_c', 'chi_tower_b', 'nyc_tower_a', 'chi_tower_d', 'nyc_tower_c', 'nyc_tower_b'], { ...CORE, scale: [0.8, 1], gap: [1, 3], tree: 0.3 }), mid: Z(['nyc_tower_a', 'nyc_brown_*', 'flats_*', 'chi_house_*'], { ...HIGH, scale: [0.8, 0.95], gap: [0.6, 2.4], tree: 0.5, tints: ['#f0d8b4', '#d99a7c', '#e8e4da'] }),
      house: Z(['chi_house_*', 'home_*', 'chi_house_b'], { ...HOMES, fence: 0.15, scale: [0.85, 1], gap: [1.5, 4], setback: [1.6, 3], tree: 0.6 }) },
    tints: PASTEL, trees: ['tree_oak', 'tree_oak', 'tree_oak', 'tree_maple'], slots: [], villageSlots: [] },
  tor: { town: 'grid', block: 34, rows: 0.6,
    zones: { tower: Z(['nyc_tower_c', 'nyc_tower_e', 'chi_tower_c', 'chi_tower_d', 'nyc_tower_c', 'nyc_tower_b'], { ...CORE, scale: [0.72, 0.95], gap: [1.2, 3.4], tree: 0.4 }), mix: Z(['nyc_tower_c', 'flats_*', 'tor_house_*', 'chi_tower_c', 'flats_*'], { ...HIGH, scale: [0.72, 0.9], gap: [1, 3], tree: 0.6, tints: ['#d89a80', '#f0dcc0', '#e6e8e8', '#c98a70'] }),
      house: Z(['tor_house_*'], { ...HOMES, fence: 0.1, scale: [0.82, 0.96], gap: [0.8, 2.2], setback: [0.8, 1.6], tree: 1 }) },
    tints: ['#ffffff'], trees: ['tree_maple', 'tree_oak', 'tree_maple'], slots: [], villageSlots: [] },
  que: { town: 'grid', block: 30, rows: 0.5,
    zones: { old: Z(['que_house_*'], { ...HIGH, scale: [0.92, 1.02], gap: [0, 0.15], setback: [0.1, 0.3], tree: 0.3 }) }, tints: ['#ffffff'], trees: ['tree_maple', 'tree_oak'], slots: [], villageSlots: [] },
  // London: brown brick rows, stone blocks with slate roofs, glass at the back (sim/places/euwest.js)
  lon: { town: 'grid', block: 34, rows: 0.4,
    zones: { row: Z(['lon_row_*'], { ...HIGH, scale: [0.94, 1], gap: [0, 0.1], setback: [0.3, 0.6], tree: 0.2 }), block: Z(['lon_office_*', 'lon_row_c', 'lon_office_*'], { ...HIGH, scale: [0.8, 0.98], gap: [0.2, 1], setback: [0.3, 0.8], tree: 0.3 }), mix: Z(['lon_row_*', 'lon_office_*', 'lon_shop', 'lon_row_*'], { ...HIGH, scale: [0.84, 1], gap: [0.1, 0.8], setback: [0.3, 0.7], tree: 0.3 }),
      glass: Z(['lon_office_*', 'van_tower_b', 'lon_row_*', 'chi_tower_d', 'lon_office_*'], { ...HIGH, scale: [0.55, 0.8], gap: [0.5, 2], setback: [0.3, 1], tree: 0.5 }) },
    tints: ['#ffffff', '#ffeedd', '#efe2d6'], trees: ['tree_oak', 'tree_oak', 'tree_birch'], slots: [], villageSlots: [] },
  // Paris: cream blocks with zinc roofs; low ones where planes come down to the strip in the Channel
  par: { town: 'grid', block: 34, rows: 0.3,
    zones: { block: Z(['par_block_a', 'par_block_b', 'par_block_c', 'par_block_b', 'par_block_d'], { ...HIGH, scale: [0.84, 0.96], gap: [0, 0.1], setback: [0.3, 0.6], tree: 0.2 }), low: Z(['par_block_d', 'par_block_a', 'par_block_b'], { ...HIGH, scale: [0.42, 0.5], gap: [0, 0.5], setback: [0.2, 0.6], tree: 0.12 }) },
    tints: ['#ffffff', '#fff6e6', '#fdeedd'], trees: ['tree_oak'], slots: [], villageSlots: [] },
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
  // Central Europe's cities built by hand (places/eualps.js): each has its own houses, wall to wall.
  prg: { town: 'grid', block: 30, rows: 0.5,
    zones: { old: Z(['prg_house_*'], { ...HIGH, scale: [0.94, 1.06], gap: [0, 0.2], setback: [0.1, 0.3], tree: 0.25 }) }, tints: ['#ffffff', '#ffe9c4', '#ffd2b4', '#d8ecd2', '#fff0a8', '#f8dcd0', '#e6ecf4'], trees: ['tree_oak'], slots: [], villageSlots: [] },
  bud: { town: 'grid', block: 36, rows: 0.7,
    zones: { old: Z(['bud_house_a', 'bud_house_b', 'bud_house_c', 'bud_house_d', 'bud_house_b'], { ...HIGH, scale: [0.94, 1.05], gap: [0, 0.3], setback: [0.1, 0.4], tree: 0.3 }) }, tints: ['#ffffff', '#fff0cc', '#ffe2a6', '#f6d8b8', '#f2ecdc', '#ffd9a0'], trees: ['tree_oak'], slots: [], villageSlots: [] },
  vie: { town: 'grid', block: 36, rows: 0.8,
    zones: { old: Z(['vie_house_a', 'vie_house_b', 'vie_house_c', 'vie_house_d', 'vie_house_b'], { ...HIGH, scale: [0.94, 1.05], gap: [0, 0.3], setback: [0.1, 0.4], tree: 0.4 }) }, tints: ['#ffffff', '#fff4dc', '#fbe8c0', '#f4efe4', '#f6e0c8', '#eef2ea'], trees: ['tree_oak'], slots: [], villageSlots: [] },
  bav: { town: 'grid', block: 28, rows: 0.4,
    zones: { old: Z(['bav_house_*'], { ...HIGH, scale: [0.9, 1.04], gap: [0.1, 0.7], setback: [0.1, 0.4], tree: 0.35, lamp: 0 }) }, tints: ['#ffffff', '#ffe9bf', '#f5c98e', '#f4b7a2', '#cfe2bd', '#c4d8ea', '#fff3d2'], trees: ['tree_oak', 'tree_apple'], slots: [], villageSlots: [] },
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
  // Africa south of the Sahara: painted shop-houses and flats in the middle, bungalows round them, thatched houses at the edge and in the villages.
  af: {
    town: 'grid', block: 38,
    zones: {
      core: Z(['flats_*', 'dm_flats_*', 'city_mod_deco', 'shop_*'], CORE),
      high: Z(['shop_*', 'dm_shop_*', 'flats_*'], HIGH),
      res: Z(['home_*', 'dm_home_*', 'af_hut_a'], { ...HOMES, fence: 0.25, gap: [2, 5] }),
      edge: Z(['af_hut_a', 'af_hut_b', 'af_hut_a', 'dm_home_a'], { ...EDGE, gap: [3, 7], fence: 0.15 }),
    },
    tints: ['#ffffff', '#ffe2b8', '#ffd0a8', '#f7c9a0', '#cfe9e4', '#fff0c4', '#f3b9a0'],
    slots: [{ at: 'head', kind: 'church' }],
    villageSlots: [],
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
  // Barcelona: blocks of ochre and cream houses with flat roofs, red-tiled homes further out.
  bcn: { town: 'grid', block: 40,
    zones: { core: Z(['flats_*', 'city_eu_mansard', 'city_sa_colonial'], CORE), high: Z(['flats_*', 'shop_*', 'city_sa_colonial'], HIGH), res: Z(['shop_*', 'flats_*', 'home_*'], { ...HOMES, fence: 0.2, gap: [0.6, 2], setback: [0.5, 2] }), edge: Z(['home_*'], EDGE) },
    tints: ['#fff0cf', '#f7d9a8', '#f3c99a', '#ffffff', '#f6e3c4', '#efc7ae', '#fbeedd'], trees: ['tree_oak', 'tree_palm', 'tree_umbrella', 'tree_oak'], slots: [], villageSlots: [] },
  veg: { town: 'grid', block: 40, zones: { res: Z(['shop_a'], HOMES), edge: Z(['home_*'], EDGE) }, tints: ['#fff0cf', '#f7d9a8'], trees: ['tree_fan_palm'], slots: [], villageSlots: [] },   // Las Vegas: every house is set by hand (sim/places/nadesert.js), the planner only does its streets, with palms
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
  // Towns round the central and eastern Mediterranean at places built by hand (sim/places/eusouth.js): Rome, Athens, Istanbul, a Tuscan hill town, Dubrovnik, the bay of Vesuvius, Venice, Pisa.
  eus_rom: { town: 'grid', block: 34, rows: 0.2, zones: { old: Z(['rom_house_*'], { ...HIGH, scale: [0.84, 1], gap: [0, 0.5], setback: [0, 0.4], tree: 0.12, lamp: 0 }) }, tints: ['#ffffff', '#f6d7a4', '#f2b98e', '#ffe6bd', '#e9a07c', '#fff1d6'], trees: ['tree_umbrella', 'tree_oak', 'tree_cypress'], slots: [], villageSlots: [] },
  eus_ath: { town: 'grid', block: 30, rows: 0.25, zones: { old: Z(['ath_house_*'], { ...HIGH, scale: [0.8, 1], gap: [0.1, 0.8], setback: [0, 0.4], tree: 0.1, lamp: 0 }) }, tints: ['#ffffff', '#fffaf0', '#fff3e0', '#ffffff', '#f7efe2'], trees: ['tree_orange', 'tree_cypress', 'tree_olive'], slots: [], villageSlots: [] },
  eus_ist: { town: 'grid', block: 30, rows: 0.4, zones: { old: Z(['ist_house_*'], { ...HIGH, scale: [0.86, 1.02], gap: [0, 0.6], setback: [0, 0.5], tree: 0.14, lamp: 0 }), garden: Z(['ist_house_*'], { ...HOMES, fence: 0, scale: [0.9, 1.05], gap: [2, 5], setback: [1, 3], tree: 0.9 }) }, tints: ['#ffffff', '#ffe9cc', '#ffd9c0', '#f6e6d2', '#fff4e2', '#f3c9b0'], trees: ['tree_oak', 'tree_cypress', 'tree_sakura'], slots: [], villageSlots: [] },
  eus_tus: { town: 'grid', block: 28, rows: 0.2, zones: { old: Z(['tus_house_*'], { ...HIGH, scale: [0.82, 0.98], gap: [0, 0.4], setback: [0, 0.3], tree: 0.04, lamp: 0 }) }, tints: ['#ffffff', '#fbe6c6', '#f3d2ac', '#fff3dd'], trees: ['tree_cypress', 'tree_olive'], slots: [], villageSlots: [] },
  eus_dub: { town: 'grid', block: 28, rows: 0.15, zones: { old: Z(['dub_house_*'], { ...HIGH, scale: [0.84, 1.02], gap: [0, 0.25], setback: [0, 0.25], tree: 0.03, lamp: 0 }), hill: Z(['dub_house_*'], { ...HOMES, fence: 0, scale: [0.84, 1], gap: [1.5, 5], setback: [0.8, 2.4], tree: 0.8 }) }, tints: ['#ffffff', '#fff8ea', '#f7ecd8', '#ffffff'], trees: ['tree_cypress', 'tree_umbrella', 'tree_orange'], slots: [], villageSlots: [] },
  eus_ves: { town: 'grid', block: 32, rows: 0.2, zones: { old: Z(['ves_house_*'], { ...HIGH, scale: [0.82, 1], gap: [0, 0.4], setback: [0, 0.4], tree: 0.08, lamp: 0 }) }, tints: ['#ffffff', '#ffe3b0', '#ffd0c0', '#fff4d8', '#f7e0e4', '#ffc9a4', '#e4efe6'], trees: ['tree_umbrella', 'tree_orange', 'tree_palm'], slots: [], villageSlots: [] },
  eus_ven: { town: 'grid', block: 30, rows: 0, zones: { old: Z(['ven_house_*', 'ven_house_*', 'ven_palace_c'], { ...HIGH, scale: [0.86, 1.04], gap: [0, 0.2], setback: [0, 0.2], tree: 0.03, lamp: 0 }) }, tints: ['#ffffff', '#ffe0c4', '#f7c9a8', '#fff0d2', '#f2b49a', '#ffd9b8'], trees: ['tree_oak', 'tree_cypress'], slots: [], villageSlots: [] },
  eus_pis: { town: 'grid', block: 32, rows: 0.2, zones: { old: Z(['pis_house_*'], { ...HIGH, scale: [0.8, 0.98], gap: [0, 0.4], setback: [0, 0.4], tree: 0.08, lamp: 0 }) }, tints: ['#ffffff', '#ffe2a8', '#f6c6a0', '#fff0cc', '#f3b79c', '#ffeec8'], trees: ['tree_umbrella', 'tree_oak', 'tree_cypress'], slots: [], villageSlots: [] },
  // Japan and Seoul (sim/places/asjapan.js): Tokyo's slim blocks, Kyoto (its houses are set by hand), a small old town, Himeji's flats, Seoul.
  asj_tyo: { town: 'grid', block: 30, rows: 0.3, zones: { slim: Z(['tyo_slim_*'], { ...HIGH, scale: [0.94, 1.06], gap: [0, 0.5], setback: [0, 0.4], tree: 0.05, lamp: 0 }), high: Z(['tyo_high_*', 'tyo_slim_*', 'tyo_slim_*'], { ...HIGH, scale: [0.66, 0.86], gap: [0.6, 2], setback: [0.3, 1], tree: 0.1, lamp: 0 }) }, tints: ['#ffffff', '#f6ead8', '#f3c9a4', '#e9a27c', '#ffffff', '#dfe6ea', '#f7dcb0'], trees: ['tree_oak', 'tree_birch'], slots: [], villageSlots: [] },
  asj_kyo: { town: 'grid', block: 28, zones: { old: Z(['kyo_machi_*'], { ...HIGH, scale: [0.95, 1], gap: [0, 0.3], setback: [0, 0.3], tree: 0.05, lamp: 0 }) }, tints: ['#ffffff'], trees: ['tree_sakura', 'tree_red_pine'], slots: [], villageSlots: [] },
  asj_jp: { town: 'grid', block: 28, rows: 0.2, zones: { old: Z(['jp_home_*', 'kyo_machi_*', 'jp_home_*'], { ...HIGH, scale: [0.86, 1], gap: [0.6, 2], setback: [0.4, 1.4], tree: 0.2, lamp: 0 }) }, tints: ['#ffffff', '#fff6e8', '#ffffff', '#f2e6d2'], trees: ['tree_sakura', 'tree_red_pine', 'tree_oak'], slots: [], villageSlots: [] },
  asj_him: { town: 'grid', block: 30, rows: 0.3, zones: { mid: Z(['tyo_slim_g', 'tyo_slim_d', 'tyo_slim_b', 'tyo_slim_f', 'tyo_slim_g'], { ...HIGH, scale: [0.86, 1], gap: [0.8, 2.4], setback: [0.6, 1.6], tree: 0.3, lamp: 0 }), old: Z(['kyo_machi_*', 'jp_home_*'], { ...HIGH, scale: [0.84, 0.96], gap: [0.4, 1], setback: [0.2, 0.8], tree: 0.1, lamp: 0 }), homes: Z(['jp_home_*', 'jp_home_*', 'tyo_slim_g', 'tyo_slim_d'], { ...HOMES, fence: 0, scale: [0.86, 0.98], gap: [1.4, 3], setback: [0.8, 2], tree: 0.5 }) }, tints: ['#ffffff', '#f7efe0', '#f3cdbb', '#f0b8a4', '#ffffff', '#efe6d8'], trees: ['tree_oak', 'tree_sakura', 'tree_birch'], slots: [], villageSlots: [] },
  asj_seo: { town: 'grid', block: 32, rows: 0.3, zones: { mid: Z(['tyo_slim_*', 'tyo_slim_*', 'tyo_high_c'], { ...HIGH, scale: [0.9, 1.04], gap: [0.4, 1.6], setback: [0.3, 1.2], tree: 0.2, lamp: 0 }), high: Z(['tyo_high_*', 'van_tower_a', 'chi_tower_d', 'tyo_slim_e'], { ...HIGH, scale: [0.62, 0.86], gap: [2, 5], setback: [1, 3], tree: 0.5, lamp: 0 }), low: Z(['jp_home_*', 'tyo_slim_g', 'tyo_slim_b', 'tyo_slim_h'], { ...HOMES, fence: 0, scale: [0.86, 1], gap: [1, 2.6], setback: [0.6, 1.8], tree: 0.4 }) }, tints: ['#ffffff', '#f1f4f4', '#f3d2b4', '#ffffff', '#e2ecef', '#eab996'], trees: ['tree_oak', 'tree_aspen', 'tree_birch'], slots: [], villageSlots: [] },
  // India's four cities built by hand (sim/places/asindia.js): the houses are set there, these give the streets their trees and lamps.
  asi_del: { town: 'grid', block: 34, rows: 0.35, zones: { old: Z(['ind_house_*'], { ...HIGH, gap: [0, 0.4], tree: 0.1, lamp: 0 }) }, tints: ['#ffffff', '#ffe2a8', '#f6c9a0', '#e8d2b0', '#f3b7a2'], trees: ['tree_oak', 'tree_banyan', 'tree_oak'], slots: [], villageSlots: [] },
  asi_jai: { town: 'grid', block: 34, rows: 0, zones: { old: Z(['jai_house_*'], { ...HIGH, gap: [0, 0.4], tree: 0, lamp: 0 }) }, tints: ['#ffffff', '#ffe6dc'], trees: ['tree_oak'], slots: [], villageSlots: [] },
  asi_how: { town: 'grid', block: 34, rows: 0.4, zones: { old: Z(['how_house_*'], { ...HIGH, gap: [0, 0.4], tree: 0.1, lamp: 0 }) }, tints: ['#ffffff', '#ffe2a8', '#cfe3c2', '#f0b8a0'], trees: ['tree_oak', 'tree_banyan', 'tree_palm'], slots: [], villageSlots: [] },
  asi_mum: { town: 'grid', block: 34, rows: 0.4, zones: { old: Z(['mum_deco_*'], { ...HIGH, gap: [0, 0.4], tree: 0.1, lamp: 0 }) }, tints: ['#ffffff', '#ffe2c0', '#cfe6e2', '#f6c9c0'], trees: ['tree_palm', 'tree_oak', 'tree_palm'], slots: [], villageSlots: [] },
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
  if (lat <= 12 && lat > -36 && lon > -18 && lon < 52) return lon > 38.6 && lat > -9 && lat < 5 ? 'dm' : lat < -32.4 && lon < 23 ? 'med' : 'af';   // Africa: the coast of Zanzibar and Mombasa, the white gables of the Cape, and the rest
  if (lat >= 41 && lat < 69 && lon > -12 && lon < 50) return 'eu';
  if ((lat > 23 && lon < -55) || (lat < -11 && lon > 110)) return 'mod';
  return 'sa';
}

// The mud towns of Persia (sim/places/aswest.js): as 'dm', but without rows of trees beside their lanes, and with no landmarks but the ones the place sets.
TOWN_STYLES.asw_town = { ...TOWN_STYLES.dm, rows: 0, slots: [], villageSlots: [] };
// Yard and square trees by climate.
export function treesAt(lat, style) {
  const a = Math.abs(lat);
  if (TOWN_STYLES[style]?.trees) return TOWN_STYLES[style].trees;
  if (style === 'ea') return ['tree_sakura', 'tree_oak'];
  if (style === 'in') return ['tree_palm', 'tree_banyan', 'tree_rainforest'];
  if (style === 'mn' || style === 'ti') return ['tree_poplar', 'tree_birch'];
  if (style === 'af') return a < 9 ? ['tree_palm', 'tree_thorn', 'tree_rainforest', 'tree_palm', 'tree_oak', 'tree_flamboyant'] : ['tree_thorn', 'tree_oak', 'tree_jacaranda', 'tree_palm', 'tree_thorn'];
  if (style === 'dm' && lat > 11 && lat < 34) return ['tree_date_palm', 'tree_thorn'];
  if (style === 'med') return ['tree_cypress', 'tree_oak'];
  if (a < 26) return ['tree_palm', 'tree_rainforest'];
  if (style === 'dm') return ['tree_palm', 'tree_acacia'];
  if (a > 50) return ['tree_pine', 'tree_birch'];
  return ['tree_oak', 'tree_birch', 'tree_oak'];
}
