// Which kind of bridge a road gets, by the part of the world, its length and how high it stands. Only names, colours and proportions: they are
// drawn in view/bridges.js. A kind may ask for a hump (`rise`, share of the length), which the road then follows (roadline.js).
const inBox = (la, lo, a, b, c, d) => la >= a && la <= b && lo >= c && lo <= d;
const pick = (seed, list) => list[Math.floor(seed * list.length) % list.length];

// len: metres; high: metres from the road down to the ground or the water; seed: 0..1, the same for a bridge for ever.
export function bridgeKind(lat, lon, len, high, dirt, seed) {
  if (dirt) return { kind: 'timber' };
  const stone = (tone, o) => ({ kind: 'stone', tone, ...o }), arch = high > 9 && len > 22;
  // ---- the Americas ----
  if (lon < -30 && lat > 14) {
    if (inBox(lat, lon, 14, 33, -118, -86)) return arch ? { kind: 'arch', paint: 'cream' } : len > 44 ? { kind: 'stayed', paint: 'sun' } : stone(pick(seed, ['rose', 'sand', 'ochre']));                    // Mexico: colonial stone
    if (inBox(lat, lon, 28, 43, -122, -102)) return arch || len > 30 ? { kind: 'arch', paint: 'cream' } : { kind: 'truss', paint: pick(seed, ['rust', 'sage']) };                                              // the dry West
    if (inBox(lat, lon, 39, 50, -84, -58) && len < 30) return { kind: 'covered', paint: pick(seed, ['barn', 'barn', 'white', 'grey']) };                                                                       // New England, Quebec
    if (inBox(lat, lon, 32, 60, -130, -118) && len > 26) return { kind: 'suspension', paint: 'golden' };                                                                                                    // the Pacific side
    if (inBox(lat, lon, 28, 39, -98, -75) && len < 20) return { kind: 'girder', paint: 'cream' };
    if (len > 46) return { kind: 'suspension', paint: pick(seed, ['sky', 'golden', 'sage']) };
    return { kind: 'truss', paint: pick(seed, ['rust', 'sage', 'silver', 'sky']) };
  }
  if (lon < -30) {
    const andes = inBox(lat, lon, -35, 11, -79, -65) && high > 5;
    if (inBox(lat, lon, -12, 7, -76, -49)) return len > 40 ? { kind: 'stayed', paint: 'white' } : { kind: 'trestle', paint: 'hardwood' };                                                                        // the Amazon: hardwood on piles
    if (andes || inBox(lat, lon, -24, 11, -82, -65)) return stone(pick(seed, ['sand', 'rose', 'ochre']), { gate: len < 34 });                                                                                   // the Andes: colonial stone with a gate house
    if (lat < -38) return { kind: 'truss', paint: pick(seed, ['rust', 'silver', 'rust']) };                                                                                                                 // Patagonia
    if (len > 38) return { kind: 'stayed', paint: 'white' };                                                                                                                                                // the Paraná, Brazil
    return inBox(lat, lon, -24, 0, -50, -34) ? stone('white', { rise: 0.05 }) : { kind: 'girder', paint: pick(seed, ['cream', 'sun']) };
  }
  // ---- Europe ----
  if (inBox(lat, lon, 35, 72, -25, 45)) {
    if (lat > 58) return len > 40 ? { kind: 'stayed', paint: 'white' } : pick(seed, [{ kind: 'girder', paint: 'cream' }, { kind: 'truss', paint: 'rust' }, stone('grey')]);
    if (inBox(lat, lon, 50, 58, -11, 2)) return arch ? stone('grey') : len > 40 ? { kind: 'suspension', paint: 'sage' } : stone('grey', { rise: 0.055 });                                                  // Britain, Ireland
    if (inBox(lat, lon, 50, 55, 3, 15) && len > 34) return { kind: 'truss', paint: pick(seed, ['sage', 'sky']) };
    if (lon > 27 && lat > 45) return len > 34 ? { kind: 'truss', paint: pick(seed, ['silver', 'sage']) } : stone('sand');
    return stone(lat < 45 ? pick(seed, ['sand', 'ochre', 'white']) : pick(seed, ['sand', 'grey', 'rose']));
  }
  // ---- Asia ----
  if (inBox(lat, lon, 30, 46, 129, 146)) return len < 34 && !arch ? { kind: 'red', paint: 'vermilion', rise: 0.085 } : { kind: 'suspension', paint: 'white' };                                              // Japan
  if (inBox(lat, lon, 18, 43, 97, 129)) return len > 40 ? { kind: 'stayed', paint: pick(seed, ['white', 'red']) } : stone('white', { rise: 0.075, balusters: true });                                         // China, Korea: white moon bridges
  if (inBox(lat, lon, -11, 18, 93, 155)) return len > 40 ? { kind: 'stayed', paint: 'sun' } : { kind: 'trestle', paint: 'bamboo' };                                                                         // the south-east
  if (inBox(lat, lon, 5, 36, 66, 93)) return len > 44 ? { kind: 'truss', paint: 'silver' } : stone(pick(seed, ['red', 'red', 'rose']));                                                                       // India: red sandstone
  if (lat > 46 && lon > 45) return len > 46 ? { kind: 'suspension', paint: 'silver' } : { kind: 'truss', paint: pick(seed, ['silver', 'sage', 'rust']) };                                                      // Siberia, the steppe
  if (inBox(lat, lon, 12, 46, 25, 80)) return stone(pick(seed, ['sand', 'ochre', 'sand']));                                                                                                                  // the desert lands, Persia
  // ---- Africa, Australia and the rest ----
  if (inBox(lat, lon, 28, 38, -18, 12)) return arch ? { kind: 'arch', paint: 'cream' } : stone(pick(seed, ['ochre', 'sand', 'rose']), { gate: len < 30 });                                                    // the Maghreb: old stone with a gate house
  if (inBox(lat, lon, 11, 38, -18, 25)) return len > 44 ? { kind: 'stayed', paint: 'sun' } : stone(pick(seed, ['ochre', 'red', 'sand']));                                                                     // the Sahara and the Sahel: the red of the earth
  if (inBox(lat, lon, -12, 11, -18, 30)) return len > 40 ? { kind: 'suspension', paint: 'sage' } : { kind: 'trestle', paint: 'hardwood' };                                                                    // the Congo and the Gulf of Guinea: hardwood on piles
  if (inBox(lat, lon, -27, -11, 42, 52)) return { kind: 'truss', paint: pick(seed, ['sky', 'sun']) };                                                                                                        // Madagascar
  if (inBox(lat, lon, -36, -22, 10, 34)) return arch || len > 34 ? { kind: 'arch', paint: 'cream' } : stone(pick(seed, ['sand', 'white', 'rose']));                                                           // the Cape and the Highveld: sandstone, white arches over the gorges
  if (lat < -10 && lon > 110) return arch ? { kind: 'arch', paint: 'cream' } : { kind: 'trestle', paint: 'grey' };
  return len > 40 ? { kind: 'arch', paint: 'cream' } : { kind: 'truss', paint: pick(seed, ['rust', 'sun', 'sage']) };
}
