// Small maths on unit directions [x, y, z]: what all plane flights reckon with. It imports nothing of the game's rules, so that any file may use it without going round in a circle.
import { R } from '../sim/size.js';

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const list = v => [v.x, v.y, v.z];
// Metres over the ground between two places, and the level direction at `a` that leads to `b`.
export const metres = (a, b) => R * Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));
export const toward = (a, b) => { const k = dot(a, b); return unit([b[0] - a[0] * k, b[1] - a[1] * k, b[2] - a[2] * k]); };
// The place `d` metres from `a` along the level direction `way`.
export const ahead = (a, way, d) => { const c = Math.cos(d / R), s = Math.sin(d / R); return [a[0] * c + way[0] * s, a[1] * c + way[1] * s, a[2] * c + way[2] * s]; };
export const at = (dir, alt) => [dir[0] * (R + alt), dir[1] * (R + alt), dir[2] * (R + alt)];
