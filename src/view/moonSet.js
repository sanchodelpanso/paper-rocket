// The Moon in rocket flights (Missions 11 and 12): its ground in the scene over the world, gold rings round the craters to
// photograph, the frame of the camera on the ground, and the pictures themselves. The ground is moonView.js, shared with the
// free camera; from far away the sky's own disc shows it, and close by that disc hides under the ground.
import { album } from '../game/album.js';
import * as THREE from 'three';
import { MoonView } from './moonView.js';
import { plainMaterial } from './chunks.js';
import { RM, moonDir, moonHeight } from '../sim/moon.js';
import { moonPos, sunDir } from '../sim/celestial.js';
import { smooth } from '../sim/planet.js';
import { LandingSite } from './landingSite.js';

const NEAR = 24000, FAR = 30000, HALF = 215, MARK = 150;   // the ground fades in between these distances · half of what a picture shows (m), and of its frame on the ground
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const W = new THREE.Vector3(), C3 = new THREE.Vector3(), C = new THREE.Color();
// Two directions along the ground at d.
const flatAt = d => { const u = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)); return [u, cross(d, u)]; };
// A flat band on the ground between the radii r0 and r1 (m) round the direction d, h metres above it.
export function band(d, r0, r1, h, n = 120, coarse = 3, ground = x => moonHeight(x, coarse)) {
  const [u, v] = flatAt(d), p = [], ix = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; for (const r of [r0, r1]) { const s = Math.sin(r / RM), c = Math.cos(r / RM), q = [0, 1, 2].map(k => d[k] * c + (u[k] * Math.cos(a) + v[k] * Math.sin(a)) * s), l = RM + ground(q) + h; p.push(q[0] * l, q[1] * l, q[2] * l); } if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
export const flatPaint = (color, opacity = 1) => plainMaterial(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));

export class MoonSet {
  constructor(game) { this.game = game; this.mv = game.moon?.view || new MoonView(); this.own = new THREE.Group(); this.own.matrixAutoUpdate = false; this.t = 0; this.rings = []; this.shot = null; this.cam = new THREE.PerspectiveCamera(60, 1, 3, 9000); }
  open(f) {
    this.f = f; const G = this.game; G.over.add(this.mv.group, this.own); this.mv.group.visible = this.own.visible = false; this.shot = null; this.lit = 1; for (const c of [...this.own.children]) this.own.remove(c); this.rings = [];
    for (const p of f.def.spots || []) { const g = new THREE.Group(), d = moonDir(p.lat, p.lon), m = flatPaint('#ffcf4a', 0.95), e = new THREE.Mesh(band(d, p.r * 1.1, p.r * 1.1 + 11, 8, 220, 0), m), e2 = new THREE.Mesh(band(d, p.r * 1.1 + 18, p.r * 1.1 + 21.5, 8, 220, 0), m); g.add(e, e2); g.traverse(o => { o.frustumCulled = false; }); this.own.add(g); this.rings.push({ p, m, g }); }
    if (this.site) { this.site.base.removeFromParent(); this.site.ground.removeFromParent(); } this.land = null; if (f.def.site) { this.land = this.site ||= new LandingSite(this); this.land.open(f); this.own.add(this.land.own); G.over.add(this.land.base, this.land.ground); }
    if (f.def.spots) { const n = 8 * 5 * 2, g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (let a = 0; a < 8; a++) for (let i = 0; i < 4; i++) { const k = (a * 5 + i) * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(ix); this.finder = new THREE.Mesh(g, flatPaint('#ffffff', 0.9)); this.finder.frustumCulled = false; this.finder.renderOrder = 3; this.own.add(this.finder); }
  }
  close() { this.land = null; if (this.site) { this.site.base.removeFromParent(); this.site.ground.removeFromParent(); this.site.shadow(this.game.sun2, { s: {}, agl: 0 }, W, W); } this.finder = null; const s = this.game.sky?.compMat?.uniforms; if (s) s.u_moonRadius.value = RM; this.mv.group.removeFromParent(); this.own.removeFromParent(); this.f = null; }
  get near() { return this.mv.group.visible; }
  // Is the ship in sunlight, or behind the Moon? (1 or 0, soft at the edge)
  sunny(pos, t) { const m = moonPos(t), s = sunDir(t); W.set(pos.x - m[0], pos.y - m[1], pos.z - m[2]); const a = W.x * s[0] + W.y * s[1] + W.z * s[2]; return a > 0 ? 1 : smooth(RM - 30, RM + 70, Math.sqrt(Math.max(0, W.lengthSq() - a * a))); }
  update(f, fr, dt) {
    this.t += dt; this.mv.prepare(dt, 2); if (this.shot && this.shot.p.id !== 'earth') this.snap(f, fr); this.land?.update(f, fr, dt); if (!this.near) return; const got = f.m.shots || {}, leg = f.leg, on = leg?.over ? leg.over(f) : null;
    for (const r of this.rings) { const done = got[r.p.id] !== undefined, hot = on && on.id === r.p.id; r.m.color.set(done ? '#7fd46a' : '#ffcf4a'); r.m.opacity = done ? 0.55 : hot ? 0.75 + 0.25 * Math.sin(this.t * 9) : 0.92; } if (this.finder) { this.finder.visible = !!leg?.over && f.k.moonAlt < 2500; if (this.finder.visible) this.frameOn(f, on); }
  }
  // The four corners of the picture the camera would take now, on the ground under the ship.
  frameOn(f, on) {
    const k = f.k, M = k.M, own = v => [v[0] * M.x[0] + v[1] * M.x[1] + v[2] * M.x[2], v[0] * M.y[0] + v[1] * M.y[1] + v[2] * M.y[2], v[0] * M.z[0] + v[1] * M.z[1] + v[2] * M.z[2]], d = own(k.mUp), a = own(k.fwd), b = cross(a, d), P = this.finder.geometry.attributes.position, aim = f.leg.frame?.(f) || { aim: 0, off: 1e9 }, h = MARK, arm = 56, w = 6; let i = 0; const put = (x, y) => { const q = unit([0, 1, 2].map(n => d[n] + (a[n] * x + b[n] * (y + aim.aim)) / RM)), l = RM + moonHeight(q, 4) + 8; P.setXYZ(i++, q[0] * l, q[1] * l, q[2] * l); };
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (const along of [0, 1]) for (let j = 0; j < 5; j++) { const t = j / 4 * arm; if (along) { put(sx * (h - t), sy * h); put(sx * (h - t), sy * (h - w)); } else { put(sx * h, sy * (h - t)); put(sx * (h - w), sy * (h - t)); } } P.needsUpdate = true; this.finder.material.color.set(aim.off < MARK ? '#8dff78' : on ? '#ffcf4a' : '#ffffff');
  }
  // Low over the ground the light always comes in at a slant (at most ~25 degrees high, lower still for a picture): at noon no crater would show. A picture of the dark side is exposed for a long time (`long`): it shows the ground as in a low sun, never a black card.
  slant(t, p, low = 0.36, long = false) { const s = sunDir(t), m = moonPos(t), r = [p.x - m[0], p.y - m[1], p.z - m[2]], l = Math.hypot(...r), u = r.map(x => x / l), e = s[0] * u[0] + s[1] * u[1] + s[2] * u[2], w = 1 - smooth(700, 3200, l - RM); if (!long && (w <= 0 || e < low)) return s; const e2 = low + Math.max(0, e - low) * 0.12, f = unit(s.map((x, i) => x - u[i] * e)), k = Math.sqrt(1 - e2 * e2); return unit(s.map((x, i) => x + (f[i] * k + u[i] * e2 - x) * (long ? 1 : w))); }
  // Right before the scene over the world is drawn: put the Moon where this camera needs it.
  before(c) {
    const f = this.f; if (!f) return; const t = f.k.s.t, m = moonPos(t), away = Math.hypot(c.position.x - m[0], c.position.y - m[1], c.position.z - m[2]), fade = 1 - smooth(NEAR, FAR, away), U = this.game.sky?.compMat?.uniforms, v = this.mv; if (U) { U.u_moonMapOn.value = v.map.on; U.u_moonRadius.value = fade >= 1 ? RM - 60 : RM; }
    v.group.visible = this.own.visible = fade > 0; if (!fade) return; v.update(t, c, this.slant(t, c.position)); v.u.uFade.value = fade; this.land?.shadow(this.game.sun2, f.k, this.game.fr.up, this.game.world.sunDir); this.own.matrix.copy(v.group.matrix); this.own.matrixWorldNeedsUpdate = true; if (this.shot?.p.id === 'earth') this.game.view.actors.visible = this.own.visible = false;
  }
  // Right after the whole picture is finished: the picture of the Earth over the Moon's edge is cut out of it.
  after(c) {
    const s = this.shot; if (!s || s.p.id !== 'earth') return; this.shot = null; this.game.view.actors.visible = true; const e = this.game.renderer.domElement, H = e.height, wide = Math.min(H * 0.74, e.width * 0.6); W.set(0, 0, 0).project(c); const x = (W.x + 1) / 2 * e.width, y = (1 - W.y) / 2 * H, k = document.createElement('canvas'); k.width = k.height = 420; const at = (v, m) => Math.max(0, Math.min(m - wide, v)); k.getContext('2d').drawImage(e, at(x - wide * 0.5, e.width), at(y - wide * 0.36, H), wide, wide, 0, 0, 420, 420); this.done(k, s);
  }
  // The picture he aimed, without the ship: what stood in the frame, with a little land round it. It is drawn into a corner of the screen before the frame covers it again.
  snap(f, fr) {
    const s = this.shot, G = this.game, r = G.renderer, c = this.cam, k = f.k, d = moonDir(s.p.lat, s.p.lon), M = this.mv.M; this.shot = null; if (!M) return; const e = r.domElement, S = Math.min(420, e.height, e.width), h = Math.max(60, k.moonAlt); W.set(...[0, 1, 2].map(i => M.p[i] + (M.x[i] * d[0] + M.y[i] * d[1] + M.z[i] * d[2]) * RM)); c.position.copy(fr.pos); c.up.copy(fr.fwd); c.fov = 2 * Math.atan(HALF / h) * 180 / Math.PI; c.near = 5; c.far = 9000; const K = k.M, own = v => [K.x, K.y, K.z].map(q => v[0] * q[0] + v[1] * q[1] + v[2] * q[2]), dn = own(k.mUp), rt = cross(own(k.fwd), dn), q = unit(dn.map((x, i) => x + rt[i] * (f.leg.frame?.(f).aim || 0) / RM)); W.set(...[0, 1, 2].map(i => M.p[i] + (M.x[i] * q[0] + M.y[i] * q[1] + M.z[i] * q[2]) * RM)); const over = W.clone().sub(C3.set(...M.p)).normalize().multiplyScalar(fr.pos.distanceTo(C3)).add(C3); c.position.lerp(over, 0.8); c.lookAt(W); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const sh = r.shadowMap.autoUpdate, was = [G.view.actors.visible, this.own.visible]; r.shadowMap.autoUpdate = false; G.view.actors.visible = this.own.visible = false; this.mv.update(k.s.t, c, this.slant(k.s.t, c.position, 0.25, true)); G.looks.overlay(G.over, c, { vac: 1 }, { x: 0, y: 0, w: S, h: S }, '#05070d');
    const cv = document.createElement('canvas'); cv.width = cv.height = 420; cv.getContext('2d').drawImage(e, 0, e.height - S, S, S, 0, 0, 420, 420); [G.view.actors.visible, this.own.visible] = was; r.shadowMap.autoUpdate = sh; this.done(cv, s);
  }
  done(canvas, s) { const o = s.off, g = this.game; if (s.p.id === 'earth' && !g.free) album.put(g.id, canvas, 0.5, 0.44); g.dash.photo(canvas, s.p.name, s.p.id === 'earth' ? s.p.text : (o < 50 ? 'Right in the middle! ' : '') + s.p.text); (this.f.pics ||= []).push({ id: s.p.id, name: s.p.name, canvas }); }
  event(type, d) { this.land?.event(type, d); if (type === 'photo') { this.shot = d; this.game.sound.play('camera', 0.9); this.game.dash.flash(); } if (type === 'retry') this.shot = null; }
}
void C;
