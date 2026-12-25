// How assets/terrain/places.bin is laid out: one picture of W × H pixels (RGBA, a byte each), gzipped, after two 16-bit numbers W and H.
//   rows 0 … 359: the globe in half degrees, from 90° N and 180° W: which places (their number + 1) touch the cell, up to three (r, g, b; the byte a holds what is over 255: two bits each, r's lowest)
//   rows 360 …: eight pixels for each place, numbers of 24 bits: latitude, longitude, bearing, half width of its map (m), the middle of its map right and ahead (m), 0, 0
//   then the maps, SIDE × SIDE pixels each, PER in a row: r the ground's paint, g its share, b the water's tint, a its share. Row 0 is nearest to the viewer (v smallest).
export const W = 1536, GX = 720, GY = 360, SIDE = 96, PER = 16, EACH = 8, MOST = 1023;   // MOST: so many places can be told apart
export const rowsFor = n => Math.ceil(n * EACH / W), top = n => GY + rowsFor(n), heightFor = n => top(n) + Math.ceil(n / PER) * SIDE;
export const SPAN = 4096;   // metres are kept as (m + SPAN) / (2 × SPAN) of 24 bits
