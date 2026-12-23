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
  uKeyNight: { value: new THREE.Vector3(0.135, 0.190, 0.350) }, uShadeNight: { value: new THREE.Vector3(0.070, 0.100, 0.215) },
};

// Land.
export const land = {
  // Green land is mapped onto this ramp by tone, so every meadow is mixed from the same tubes of paint.
  uGrass0: col('#436a3c'), uGrass1: col('#6b9046'), uGrass2: col('#90ab52'), uGrass3: col('#a9b468'),
  uGrassMix: num(0.82),          // how much of the ramp replaces the ground's own green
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

// Water: rivers, lakes and the sea.
export const water = {
  uWaShore: col('#a5ddd2'), uWaShallow: col('#5fb9c4'), uWaMid: col('#3d93bd'), uWaDeep: col('#2c6ea6'), uWaFoam: col('#f7f6ee'),
  uWaSky: col('#a9dbe6'), uWaDark: col('#2f7f92'),
};

// Sky and air. Each hour has a low, a middle and a high colour; the glow stands around the sun in the evening.
export const air = {
  uSkyD0: col('#b8d8dc'), uSkyD1: col('#72b6d6'), uSkyD2: col('#2f86c2'),   // day
  uSkyG0: col('#ffdba3'), uSkyG1: col('#c3b9ae'), uSkyG2: col('#4f86b4'),   // low golden sun
  uSkyK0: col('#d3a0a2'), uSkyK1: col('#8583a8'), uSkyK2: col('#33497a'),   // after sunset
  uSkyN0: col('#24406b'), uSkyN1: col('#162a52'), uSkyN2: col('#0a1534'),   // night
  uGlowG: col('#ffcf86'), uGlowK: col('#f79a66'),
  uHazeNear: col('#79b0c2'),                                                // what the air adds first, before the sky's own colour
  uHazeFrom: num(130), uHazeTo: num(680), uHazeMax: num(0.84),
  uMist: num(0.55),              // pale mist lying low, far off
  uCloudLit: col('#fdf8ea'), uCloudMid: col('#d3dfe6'), uCloudShade: col('#a3b9cb'),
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
  uLumps: num(24),               // how deep the cauliflower lumps are cut (m)
  uFine: num(8),                 // the small ones, seen close by
  uSharp: num(15),               // how soft edges are at most (m): far ones; close by they get crisp
  uThick: num(0.085),            // how much of the light behind a metre of cloud takes away
};

// Ink, brush filter and finish.
export const finish = {
  uInk: num(0.85), uInkCol: col('#27303a'), uInkWidth: num(1.0),
  uPaintR: num(3.0),             // brush filter radius at 1080 lines (0 = off)
  uGrain: num(0.028),            // paper grain
  uSat: num(1.05), uContrast: num(1.09),
};
