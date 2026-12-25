// The painter's palette and dials for the anime look. Everything here is a uniform object, so it can be tuned live
// (window.__game.looks.anime.paint in the console). Colours were picked from docs/reference/art-target-anime.webp.
import * as THREE from 'three';

const col = hex => ({ value: new THREE.Color(hex) });   // THREE.Color stores linear values: right for the shaders
const num = v => ({ value: v });

// Light: what a surface colour is multiplied by, in the sun and in the shade, through the day.
export const light = {
  uKeyDay: { value: new THREE.Vector3(1.10, 1.045, 0.93) }, uShadeDay: { value: new THREE.Vector3(0.36, 0.56, 0.66) },
  uKeyGold: { value: new THREE.Vector3(1.32, 0.86, 0.52) }, uShadeGold: { value: new THREE.Vector3(0.40, 0.42, 0.62) },
  uKeyDusk: { value: new THREE.Vector3(0.74, 0.44, 0.46) }, uShadeDusk: { value: new THREE.Vector3(0.27, 0.27, 0.46) },
  uKeyNight: { value: new THREE.Vector3(0.058, 0.090, 0.200) }, uShadeNight: { value: new THREE.Vector3(0.028, 0.046, 0.120) },
};

// Land.
export const land = {
  // Green land is mapped onto this ramp by tone, so every meadow is mixed from the same tubes of paint.
  uGrass0: col('#3f6a3d'), uGrass1: col('#5f8d45'), uGrass2: col('#84a64e'), uGrass3: col('#9cb159'),
  uGrassMix: num(0.90),          // how much of the ramp replaces the ground's own green
  uPatchAmt: num(1.0),           // broad brushed patches of tone
  uBrushAmt: num(0.30),          // brush marks in every flat colour
  uFieldK: num(1.0),             // painted fields
  uFieldM: num(72),              // their size (m)
  uWheat: col('#e6bf62'), uWheat2: col('#f0d583'), uCrop: col('#7fa85a'), uCrop2: col('#5f9150'), uPlough: col('#b08a58'), uHay: col('#c8c876'),
  uPathC: col('#dcc99c'), uPathEdge: col('#8f8a55'), uHedgeC: col('#4a7440'),
  uCanopy0: col('#2f5a45'), uCanopy1: col('#4f7a40'), uCanopy2: col('#95a94c'),
  uDryC: col('#c9ae72'), uRockLit: col('#aba99f'), uRockDk: col('#6f7f8c'), uRockWarm: col('#b89a78'), uSnowA: col('#f6f4ec'),
  uSandA: col('#ecd9a6'), uSandWet: col('#c9b384'),
};

// What grows on the land (cover.js).
export const cover = {
  uDense: num(1.0),              // how much of it
  uWind: num(1.0),               // how far it bows in the gusts
};

// Water: rivers, lakes and the sea.
export const water = {
  uWaShore: col('#a5ddd2'), uWaShallow: col('#5fb9c4'), uWaMid: col('#3a9fb0'), uWaDeep: col('#2a76a2'), uWaFoam: col('#f7f6ee'),
  uWaSky: col('#a9dbe6'), uWaDark: col('#1c5479'), uWaStorm: col('#33617a'),
  uSeaWave: num(1), uSeaFoam: num(1),   // how high the waves stand, how much foam they carry
};

// Sky and air. Each hour has a low, a middle and a high colour; the glow stands around the sun in the evening.
export const air = {
  uSkyD0: col('#b8d8dc'), uSkyD1: col('#66b1da'), uSkyD2: col('#2a80c6'),   // day
  uSkyG0: col('#ffdba3'), uSkyG1: col('#c3b9ae'), uSkyG2: col('#4f86b4'),   // low golden sun
  uSkyK0: col('#d3a0a2'), uSkyK1: col('#8583a8'), uSkyK2: col('#33497a'),   // after sunset
  uSkyN0: col('#24406b'), uSkyN1: col('#162a52'), uSkyN2: col('#0a1534'),   // night
  uGlowG: col('#ffcf86'), uGlowK: col('#f79a66'),
  uHazeNear: col('#79b0c2'),                                                // what the air adds first, before the sky's own colour
  uHazeFrom: num(130), uHazeTo: num(680), uHazeMax: num(0.84),
  uMist: num(0.55),              // pale mist lying low, far off
  uCloudLit: col('#fffcf3'), uCloudMid: col('#cddde8'), uCloudShade: col('#93a9c0'),
};

// The Moon's ground (moon.js): its dark seas and pale highlands, slopes that face the sun, and the shade by day and by night.
export const moon = {
  uMoonLow: col('#a3a0a8'), uMoonHigh: col('#d3cdc1'), uMoonSun: col('#fbf4e3'), uMoonShade: col('#565c86'), uMoonDeep: col('#1d2242'),
};

// Light where there is no air (pipeline.js, overlay): the sun, the shade, and the glow of the Earth or the Moon from below.
export const space = {
  key: new THREE.Vector3(1.20, 1.14, 1.02), low: new THREE.Vector3(1.25, 0.80, 0.52), dark: new THREE.Vector3(0.13, 0.17, 0.32),   // full sun, the sun low over the edge, none
  shade: new THREE.Vector3(0.235, 0.275, 0.47), night: new THREE.Vector3(0.095, 0.12, 0.25), earth: new THREE.Vector3(0.20, 0.36, 0.50), moon: new THREE.Vector3(0.27, 0.255, 0.25),
};

// The shape of the clouds (cloudPass.js).
export const clouds = {
  uLumps: num(27),               // how deep the cauliflower lumps are cut (m)
  uFine: num(10),                // the small ones, seen close by
  uSharp: num(9),                // how soft edges are at most (m): far ones; close by they get crisp
  uThick: num(0.13),             // how much of the light behind a metre of cloud takes away
  // Thunderheads: from their feet up to where the sun reaches. Always cool: white mixed with dark blue turns brown.
  uStormDeep: col('#36445f'), uStormMid: col('#7288a6'), uStormPale: col('#b9cbdc'), uStormGlow: col('#bccfff'),
  uStormThick: num(0.050), uStormSoft: num(24),   // how much light a metre of them takes away, and over how many metres they begin: far softer than the small clouds, or they look like rock
};

// Ink, brush filter and finish.
export const finish = {
  uInk: num(0.85), uInkCol: col('#27303a'), uInkWidth: num(1.0),
  uPaintR: num(3.0),             // brush filter radius at 1080 lines (0 = off)
  uGrain: num(0),                // paper grain: off (25 Dec 2026), it is fixed to the screen and looked like dirty glass when the camera moves
  uSat: num(1.05), uContrast: num(1.09),
};
