// Where the garage stands, and its own frame, in which everything about it and the lessons is written:
// metres, origin in the middle of the floor, +x along the strip, +y up, +z out of the big door toward the strip.
import * as THREE from 'three';
import { M1 } from '../sim/planet.js';
import { frameAt } from '../view/world3d.js';
import { R } from '../sim/planet.js';
import { meshHeightDir } from '../sim/tiles.js';

export const HALL = { x: 9, z: 8, eaves: 5.4, ridge: 8.6, door: 6, doorTop: 4.9 };   // inner half width and depth, roof, half the door's width
export const FLOOR = 0.1;   // the floor's height over the grass
let m = null;
export function garageMatrix() { return m ||= frameAt(M1.garage[0], M1.garage[1], null, FLOOR); }
// A point or a direction of the garage's frame in the world.
export const toWorld = (x, y, z, out = new THREE.Vector3()) => out.set(x, y, z).applyMatrix4(garageMatrix());
export const dirToWorld = (x, y, z, out = new THREE.Vector3()) => out.set(x, y, z).transformDirection(garageMatrix());
// How high the ground outside lies at x, z, in the garage's frame.
export function groundAt(x, z) { const v = toWorld(x, 0, z), l = v.length(); return meshHeightDir(v.x / l, v.y / l, v.z / l) + R - l; }
