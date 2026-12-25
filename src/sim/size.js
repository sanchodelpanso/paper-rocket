// How big the planet is. Everything that is a real place (degrees) grows with it, everything that is built or grown (houses, trees, peaks, rivers' widths) stays in metres.
export const R = 12000;                       // m
export const GROWN = R / 6000;                // how many times bigger than the 6 km planet the land was first drawn for
export const PER_DEG = R * Math.PI / 180;     // metres per degree of latitude
export const AIR = 2;                         // how many times as high the air reaches as on the first planet (there: scale height 420 m, space at 1000 m). Every height that belongs to the air is written × AIR
