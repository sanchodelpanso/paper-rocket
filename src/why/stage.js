// "Why does it do that?": small explanations in 3D in the middle of a rocket flight. The flight stands still; the camera glides away from
// the ship to a stage in the same world, and back when the page is closed. A page (pages/*.js) is a short lesson (garage/lesson.js) with
// one question, something to play with, an aim, and the answer. It is written in a frame of its own (def.frame):
//
//   pad     metres. Origin on the grass south of the launch pad (def.at: [x, z] from the pad); x east (the sea), y up, z south, toward the
//           camera. Its things stand in the world itself: sun, shadows, wind. lift(h) carries the whole stage h metres up into the sky.
//   orbit   kilometres. Origin in the middle of the Earth; y up through the launch pad, x east, z toward the camera (which looks from the
//           south): flying east goes to the right. Its things are drawn in the second scene, over the world (rocketGame.js, over).
//   high    metres. Origin def.h metres above the launch pad (a low orbit if not given), axes as orbit: for close-ups in space over the real Earth.
//   moon    metres. Origin on the Moon's ground at a sunny place (or def.spot); y up, sun from the left, the Earth over the horizon behind.
//   round   kilometres. Origin in the middle of the Moon; z toward the camera, sun from the left.
import * as THREE from 'three';
import { Stage } from '../garage/stage.js';
import { Rig, smoother } from '../garage/rig.js';
import { EAST, SOUTH } from '../view/pad.js';
import { LAUNCH } from '../sim/launchSite.js';
import { R, WATER, clamp, heightDir } from '../sim/planet.js';
import { AIR } from '../sim/size.js';
import { LOW_ORBIT } from '../sim/orbit.js';
import { DAY, homeHours, moonFrame, moonPos, space, sunDir } from '../sim/celestial.js';
import { meshHeightDir } from '../sim/tiles.js';
import { RM, moonHeight, moonInWorld } from '../sim/moon.js';
import { Page } from './page.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), KM = 1000, lerp = (a, b, k) => a + (b - a) * k, UP = V(...LAUNCH.dir), P1 = V(), A1 = V(), U1 = V(), D0 = V(), D1 = V(), W = V();
const LAWN = [32, 24];   // where a pad page stands unless it asks for another place: open grass between the pad and the sea. Farther than ~58 m from the pad stand trees: keep the camera nearer than that

export class WhyStage extends Stage {
  // parts: what every stage needs (garage/stage.js), and game: the rocket game
  constructor(parts) { super(parts); this.main = this.scene; this.rig = new Rig(this.camera, this.M); this.rig.low = -1e9; this.way = 'Back to the flight'; this.time = 0; this.focus = V(); this.box = 45; this.hub = V(); this.big = R; this.g = null; this.sky = 0; this.pages = []; this.i = 0; }

  // ---------- Open, next, back ----------
  // pages: [{ id, load }] of this flight, i: the one to begin with
  async open(pages, i = 0) {
    const c = this.camera; this.speaker = this.game.f.who; this.pages = pages; this.active = true; this.leaving = false; const ship = this.game.fr.pos; this.home = { P: c.position.clone(), A: ship.clone(), U: c.up.clone(), fov: c.fov, t: this.game.f.k.s.t }; const ahead = c.getWorldDirection(V()); this.home.A = c.position.clone().addScaledVector(ahead, clamp(c.position.distanceTo(ship), 10, 400));
    document.body.classList.add('in-why'); this.time = this.home.t; await this.show(i, 2.6);
  }
  async show(i, sec = 2.2) {
    const mine = this.turn = {}, c = this.camera, from = this.g ? { P: c.position.clone(), A: this.rig.look3.clone(), U: c.up.clone(), fov: c.fov, t: this.time } : this.home; this.shut(); this.i = i; const def = (await this.pages[i].load()).default, need = await Promise.all((def.models || []).map(n => this.model(n))); if (this.turn !== mine || !this.active) return;
    this.def = def; this.place(def); const L = this.lesson = new Page(this, this.pages[i].id, def, { next: this.pages[(i + 1) % this.pages.length], more: this.pages.length > 1 }); L.models = Object.fromEntries((def.models || []).map((n, k) => [n, need[k]])); this.t1 = this.hourOf(def); this.rig.resize(innerWidth, innerHeight); this.rig.limit = def.limit || [38, 9, 34]; this.rig.zoom = 1; if (def.view) this.rig.go(def.view, 0); this.rig.update(0);
    this.g = { from, t: 0, sec, back: false }; L.machine = def.build(L) || {}; if (typeof window !== 'undefined') window.__lesson = L; L.fx.settle(); L.frame(0); L.place(1); this.glide(0); this.sound.play('servo', 0.22, 0.7); this.assets?.play?.('lab', this.sound.ctx);
  }
  next() { this.show((this.i + 1) % this.pages.length); }
  // Back to the ship. The page's things stay until the camera is on its way.
  exit() { if (!this.active || this.leaving) return; this.leaving = true; this.turn = null; const L = this.lesson; if (!this.g) return this.close(); L?.finishUp(); this.g = { from: this.home, t: 0, sec: 1.7, back: true, T: this.time }; this.onBack?.(); }
  shut() { if (this.lesson) { this.lesson.dispose(); this.lesson = null; } this.ptr = null; }
  close() { if (!this.active) return; this.shut(); this.heaven(0); this.active = false; this.leaving = false; this.turn = null; this.g = null; this.canvas.style.cursor = ''; this.camera.up.copy(this.home.U); this.camera.position.copy(this.home.P); this.camera.lookAt(this.home.A); this.camera.fov = this.home.fov; this.camera.updateProjectionMatrix(); document.body.classList.remove('in-why'); const G = this.game; if (G.view) G.view.actors.visible = true; this.moonBack(); this.onClosed?.(); }
  lessonDone() {} reopen() {}
  seen(id) { this.progress?.seen('why:' + id); }

  // ---------- Where the page stands ----------
  place(def) {
    this.heaven(0); const G = this.game, kind = this.kind = def.frame || 'pad', m = new THREE.Matrix4(); this.space = kind !== 'pad'; this.scene = this.space ? G.over : this.main; this.hub.set(0, 0, 0); this.big = R; this.risen = 0; this.box = def.box || 45; this.moonBack();
    if (kind === 'pad') { const [x, z] = def.at || LAWN, o = G.pad.at(x, G.pad.ground(x, z), z); this.ground0 = o.clone(); const y = o.clone().normalize(), ex = EAST.clone().addScaledVector(y, -EAST.dot(y)).normalize(), ez = V().crossVectors(ex, y); m.makeBasis(ex, y, ez).setPosition(o); this.focus.copy(o); }
    if (kind === 'orbit') { m.makeBasis(EAST.clone().multiplyScalar(KM), UP.clone().multiplyScalar(KM), V().crossVectors(EAST, UP).multiplyScalar(KM)); this.focus.copy(UP).multiplyScalar(R); }
    if (kind === 'high') { m.makeBasis(EAST, UP, V().crossVectors(EAST, UP)).setPosition(W.copy(UP).multiplyScalar(R + (def.h ?? LOW_ORBIT))); this.focus.setFromMatrixPosition(m); }
    if (kind === 'moon' || kind === 'round') this.moonPlace(def, m); this.frameOf(m);
  }
  // Carry a pad page h metres up into the sky.
  lift(h) { if (h === this.risen) return; this.risen = h; const e = this.M.elements, u = this.v.copy(this.ground0).normalize(), p = this.ground0; e[12] = p.x + u.x * h; e[13] = p.y + u.y * h; e[14] = p.z + u.z * h; this.inv.copy(this.M).invert(); this.moved(); }
  moved() { const L = this.lesson; if (L) { L.set.matrix.copy(this.M); L.set.matrixWorldNeedsUpdate = true; L.fx.root.matrix.copy(this.M); L.fx.root.matrixWorldNeedsUpdate = true; } this.focus.setFromMatrixPosition(this.M); this.stale = true; }
  // Near plane and sky for a pad page: close enough for things a metre away, and space where the air ends (sky: how much of it, 0 … 1).
  get near() { return this.space ? null : clamp(this.camera.position.distanceTo(this.focus) * 0.03, 0.15, 12); }
  heaven(k) { this.sky = k; const d = this.looks.anime?.dome; if (d) d.up = k * 2500 * AIR; }
  // How high the drawn ground lies at x, z of a page on the pad or on the Moon.
  ground(x, z) { const p = W.set(x, 0, z).applyMatrix4(this.M); if (this.moonView) { const q = p.sub(this.hub), l = q.length(), M = this.MW; return this.moonView.ground([M.x, M.y, M.z].map(a => (a[0] * q.x + a[1] * q.y + a[2] * q.z) / l)) - (l - RM); } const l = p.length(); return meshHeightDir(p.x / l, p.y / l, p.z / l) + R - l; }
  // On the Moon: at def.spot (a direction in its own axes), or where the sun stands 27° high and the Earth is over the horizon.
  moonPlace(def, m) {
    const t = this.game.f.k.s.t, M = this.MW = moonInWorld(t), own = v => [M.x, M.y, M.z].map(a => a[0] * v[0] + a[1] * v[1] + a[2] * v[2]), un = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], world = v => V(...[0, 1, 2].map(i => M.x[i] * v[0] + M.y[i] * v[1] + M.z[i] * v[2])), s = un(own(sunDir(t))), e = un(own(M.p.map(x => -x))); this.hub.set(...M.p); this.big = RM;
    if (this.kind === 'round') { const side = un([0, 1, 2].map(i => e[i] - s[i] * dot(e, s))), z = world(un(s.map((x, i) => x * 0.62 + side[i] * 0.55 + 0.001))).normalize(), sun = world(s), x = sun.clone().addScaledVector(z, -sun.dot(z)).normalize().negate(), y = V().crossVectors(z, x); m.makeBasis(x.clone().multiplyScalar(KM), y.clone().multiplyScalar(KM), z.clone().multiplyScalar(KM)).setPosition(this.hub); this.focus.copy(this.hub); }
    else {
      let d = def.spot, see = null; if (!d) {
        // Best: the sun 24 … 36° high from the left, the Earth over the horizon behind the stage. Where they stand in one line with the Moon that is not possible: then only the sun counts.
        const c = dot(s, e), x = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], T = Math.PI / 180, flat = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; let best = 1e9; for (let i = 0; i < 48; i++) { const S = Math.sin((24 + i % 8 * 1.7) * T), E = Math.sin((8.5 + (i >> 3) * 0.8) * T), b = (E - S * c) / (1 - c * c), a = S - b * c, g2 = (1 - a * a - b * b - 2 * a * b * c) / (1 - c * c), turn = Math.acos(clamp((c - S * E) / Math.sqrt((1 - S * S) * (1 - E * E)), -1, 1)); if (!(g2 > 0) || turn < 0.9) continue; const g = Math.sqrt(g2), D = un([0, 1, 2].map(j => a * s[j] + b * e[j] - g * x[j])), h = moonHeight(D); let rough = 0; for (let n = 0; n < 8; n++) { const q = n / 8 * 6.283, w = un(flat[0].map((_, j) => D[j] + (x[j] * Math.cos(q) + (D[(j + 1) % 3] * x[(j + 2) % 3] - D[(j + 2) % 3] * x[(j + 1) % 3]) * Math.sin(q)) * (n % 2 ? 9 : 26) / RM)); rough = Math.max(rough, Math.abs(moonHeight(w) - h) * (n % 2 ? 2 : 1)); } if (rough < best) { best = rough; d = D; see = e; } }
      }
      if (!d) { const h = Math.sin(27 * Math.PI / 180); let k = un(e.map((x, i) => x - s[i] * dot(e, s))); const base = s.map((x, i) => x * h + k[i] * Math.sqrt(1 - h * h)), q = un([s[1] * k[2] - s[2] * k[1], s[2] * k[0] - s[0] * k[2], s[0] * k[1] - s[1] * k[0]]); let best = 1e9; for (let i = 0; i < 40; i++) { const c = un(base.map((x, j) => x + q[j] * (i - 20) * 0.006 + k[j] * 0)), a = moonHeight(c); let rough = 0; for (let n = 0; n < 6; n++) { const b = n / 6 * 6.283; rough = Math.max(rough, Math.abs(moonHeight(un(c.map((x, j) => x + (q[j] * Math.cos(b) + k[j] * Math.sin(b)) * 26 / RM))) - a)); } if (rough < best) { best = rough; d = c; } } }
      const y = world(d), sun = world(s), left = sun.clone().addScaledVector(y, -sun.dot(y)).normalize().negate(), ex = left.clone().applyAxisAngle(y, 0.75), ez = V().crossVectors(ex, y); if (see) { const q = world(see); q.addScaledVector(y, -q.dot(y)).normalize(); ez.copy(q).negate().applyAxisAngle(y, 0.2); ex.crossVectors(y, ez); } m.makeBasis(ex, y, ez).setPosition(y.clone().multiplyScalar(RM + moonHeight(d)).add(this.hub)); this.focus.setFromMatrixPosition(m); this.spot = d;
    }
    const v = this.moonView = this.game.moon?.view; if (v) { this.lent = v.group.parent; this.scene.add(v.group); v.group.visible = true; }
  }
  moonBack() { const v = this.moonView; if (!v) return; this.moonView = null; if (this.lent) this.lent.add(v.group); else v.group.removeFromParent(); }

  // ---------- The clock ----------
  // def.hour: the time of day at home that shows the page best, the nearest one to now. On the Moon the clock stands still.
  hourOf(def) { const t = this.home.t; if (def.hour === undefined || this.kind === 'moon' || this.kind === 'round') return t; const d = ((def.hour - homeHours(t) + 36) % 24) - 12; return t + d / 24 * DAY; }

  // ---------- Every frame ----------
  frame(dt) {
    const L = this.lesson; if (!L) return; this.rig.update(dt); this.glide(dt); if (!this.active) return; if (!this.leaving) { L.frame(dt); if (this.lesson !== L) return; if (this.stale) { this.stale = false; this.rig.update(0); this.glide(0); } }   /* the stage has moved: the camera moves with it in the same picture */ L.fx.settle(); L.place(dt); const v = this.game.view; if (v) v.actors.visible = !this.space || (this.k ?? 1) < 0.5;
  }
  // Between the ship and the page: far away the picture zooms ten times farther every moment, and never flies through the planet.
  glide(dt) {
    const g = this.g, c = this.camera; if (!g) return; g.t += dt; const x = clamp(g.t / g.sec, 0, 1), e = smoother(g.back ? 1 - x : x), f = g.from; this.k = e; if (this.lesson) { const L = this.lesson, on = !this.space || (g.back ? x < 0.35 : x > 0.62); L.set.visible = L.fx.root.visible = on; if (!g.back && !g.here && x > 0.72) { g.here = true; L.machine?.arrive?.(); } } this.time = g.back ? lerp(f.t, g.T, e) : lerp(f.t, this.t1, e);
    if (x >= 1) { if (g.back) return this.close(); if (!g.done) { g.done = true; this.lesson?.arrived?.(); } if (!g.back) return; }
    P1.copy(c.position); A1.copy(this.rig.look3); U1.copy(c.up); D0.copy(f.P).sub(this.hub); D1.copy(P1).sub(this.hub); const l0 = D0.length(), l1 = D1.length(), h0 = Math.max(2, l0 - this.big), h1 = Math.max(2, l1 - this.big), far = Math.abs(Math.log(h1 / h0)) > 0.7 && f.P.distanceTo(P1) > 300, h = Math.exp(lerp(Math.log(h0), Math.log(h1), e)), w = far ? clamp((h - h0) / (h1 - h0), 0, 1) : e;
    if (far) { D0.divideScalar(l0); D1.divideScalar(l1); const a = D0.angleTo(D1); if (a > 1e-4) { const s = Math.sin(a), k0 = Math.sin(a * (1 - w)) / s, k1 = Math.sin(a * w) / s; D0.multiplyScalar(k0).addScaledVector(D1, k1).normalize(); } c.position.copy(D0).multiplyScalar(this.big + h).add(this.hub); } else c.position.lerpVectors(f.P, P1, e);
    if (this.hub.lengthSq() < 1) { const l = c.position.length(), m = R + Math.max(WATER, heightDir(c.position.x / l, c.position.y / l, c.position.z / l)) + 1.6; if (l < m) c.position.multiplyScalar(m / l); }
    c.up.copy(f.U).lerp(U1, e).normalize(); c.lookAt(W.copy(f.A).lerp(A1, w)); c.fov = lerp(f.fov, this.rig.v.fov, e); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  resize(w, h) { this.rig.resize(w, h); if (this.lesson) this.lesson.lay = 0; }

  // ---------- The second scene ----------
  draw() {
    const G = this.game; if (!this.space) { if (G.view?.high) G.drawShip(); return; }
    const m = this.camera, c = G.cam2, sun = this.world.sunDir, d = m.position.distanceTo(this.focus), moon = this.kind === 'moon' || this.kind === 'round'; c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.fov = m.fov; c.aspect = m.aspect; c.near = Math.max(0.3, d * 0.02); c.far = Math.max(90000, d * 2 + 30000); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const f = this.focus, up = W.copy(f).sub(this.hub).normalize(), day = clamp(up.dot(sun) * 1.4 + 0.5, 0, 1); G.sun2.position.copy(f).addScaledVector(sun, 70); G.sun2.target.position.copy(f); G.sun2.intensity = 2.8; G.sun2.color.set('#fffaf2'); G.hemi2.position.copy(up); G.hemi2.intensity = moon ? 0.3 + 0.7 * day : 0.75; G.fill2.position.copy(m.position); G.fill2.target.position.copy(f); G.fill2.intensity = 0.85; G.glow2.position.copy(f).addScaledVector(up, -40); G.glow2.target.position.copy(f); G.glow2.intensity = moon ? 1.1 * day : 0.25; G.glow2.color.set(moon ? '#d8cfc0' : '#8cc0ff'); G.hemi2.color.set(moon ? '#2a3040' : '#8fb7ea'); G.hemi2.groundColor.set(moon ? '#d8cfc0' : '#5a80a8'); G.earth.visible = !moon;
    if (this.moonView) { const s = sunDir(this.time); this.moonView.update(this.time, c, s); this.moonView.u.uFade.value = 1; const U = G.sky?.compMat?.uniforms; if (U) { U.u_moonMapOn.value = this.moonView.map.on; U.u_moonRadius.value = RM - 60; } }
    G.looks.overlay(this.scene, c, this.airNow(moon, day, d), null, null, this.lesson ? [this.lesson.fx] : null);
  }
  // The same light for the painter: hard sun, deep shade, a glow from the ground below.
  airNow(moon, day, d) { const P = this.game.looks.anime?.paint.space; if (!P) return null; const A = this.air ||= { hub: V(), key: V(), shade: V(), low: V() }; A.vac = 1; A.hub.copy(this.hub); A.key.copy(P.key); A.shade.copy(P.night).lerp(P.shade, 0.75); A.low.copy(moon ? P.moon : P.earth).multiplyScalar(this.kind === 'moon' ? day : this.kind === 'high' ? 0.4 + 0.5 * day : 0.45); A.reach = Math.min(1, 70 / Math.max(1, d)); return A; }
}
export { moonFrame, moonPos, space };
