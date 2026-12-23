// What the garage (garage.js) and the "Why?" stage of the rocket flights (src/why) share: models, places on the screen, the pointer
// (tap, drag, look round, pinch) and the keys of a lesson. A stage has a frame of its own, the matrix M: a lesson's things, its air and
// its camera (rig.js) are written in it. It runs one lesson at a time (this.lesson).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bendPoint } from '../view/bend.js';
import { dress } from './modelView.js';

export class Stage {
  // parts: { renderer, canvas, scene, camera, looks, sound, assets, cards, toggleSound, world, … }
  constructor(parts) {
    Object.assign(this, parts); this.models = {}; this.loader = new GLTFLoader(); this.lesson = null; this.active = false; this.ptr = null; this.ray = new THREE.Raycaster(); this.v = new THREE.Vector3(); this.plane = new THREE.Plane(); this.fingers = new Map(); this.hoverT = 0; this.M = new THREE.Matrix4(); this.inv = new THREE.Matrix4();
    const held = this.inHand = new Set(), on = e => held.add(e.pointerId ?? e.code), off = e => held.delete(e.pointerId ?? e.code); for (const [n, f] of [['pointerdown', on], ['pointerup', off], ['pointercancel', off], ['keydown', on], ['keyup', off]]) addEventListener(n, f, true); addEventListener('blur', () => held.clear());   // what the child holds just now: hints wait for that (lesson.js)
    const c = this.canvas; c.addEventListener('pointerdown', e => this.active && this.down(e)); addEventListener('pointermove', e => this.active && this.move(e)); addEventListener('pointerup', e => this.active && this.up(e)); addEventListener('pointercancel', e => this.active && this.up(e)); c.addEventListener('wheel', e => { if (this.active) { this.rig.wheel(Math.exp(e.deltaY * 0.0012)); e.preventDefault(); } }, { passive: false }); addEventListener('blur', () => this.lesson?.letGo());
    addEventListener('keydown', e => { if (!this.active || this.cards.isOpen || /INPUT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.code === 'KeyK') return; const L = this.lesson; if (e.code === 'Escape') this.exit(); else if (L) { if (e.code === 'KeyZ' && !e.repeat) L.setSlow(!L.slow); if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat && !L.okB.hidden && document.activeElement === document.body) L.next(); L.key(e, true); if (/^(Space|Arrow)/.test(e.code) && document.activeElement === document.body) e.preventDefault(); } e.stopImmediatePropagation(); }, true);
    addEventListener('keyup', e => { if (this.active && this.lesson && !this.cards.isOpen) { this.lesson.key(e, false); e.stopImmediatePropagation(); } }, true);
  }
  get hands() { return this.inHand.size > 0; }   // is the child holding a finger, the mouse or a key down?
  frameOf(M) { this.M.copy(M); this.inv.copy(M).invert(); }
  // A model of assets/models, once. Resolves to { root, nodes } or null when the file is missing.
  model(name) { return this.models[name] ||= this.loader.loadAsync(`assets/models/${name}.glb`).then(g => { const root = dress(g.scene), nodes = {}; root.traverse(o => { if (o.name) nodes[o.name] = o; if (o.isMesh) { o.userData.shared = true; for (const m of [].concat(o.material)) m.userData.shared = true; } }); root.updateMatrixWorld(true); return { root, nodes }; }).catch(e => { console.warn('no model', name, e.message || e); return null; }); }
  // A place in the stage's frame on the screen, in pixels; z > 1: behind the camera.
  screen(p, out = {}) { const v = this.v.copy(p).applyMatrix4(this.M); bendPoint(v, this.camera).project(this.camera); out.x = (v.x + 1) / 2 * innerWidth; out.y = (1 - v.y) / 2 * innerHeight; out.z = v.z; return out; }

  // ---------- Pointer ----------
  aim(e) { this.ray.setFromCamera({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 }, this.camera); return this.ray; }
  hit(e, list, test) { const L = list.filter(o => { let v = true; for (let p = o; p; p = p.parent) v &&= p.visible; return v && (!test || test(o)); }); if (!L.length) return null; const h = this.aim(e).intersectObjects(L, true)[0]; if (!h) return null; let o = h.object; while (o && !list.includes(o)) o = o.parent; return o && { obj: o, point: h.point }; }
  onPlane(e, out = new THREE.Vector3()) { return this.aim(e).ray.intersectPlane(this.plane, out)?.applyMatrix4(this.inv) && out; }
  get target() { return this.lesson; }
  down(e) {
    if (this.rig.path) { this.rig.path.t = Math.max(this.rig.path.t, this.rig.path.keys.at(-1)[0] - this.rig.path.last); return; }   // hurry along
    const L = this.target; this.fingers.set(e.pointerId, [e.clientX, e.clientY]); if (e.button > 0 || this.ptr || !L) return;
    const can = o => !o.userData.drag.can || o.userData.drag.can(), d = this.hit(e, L.dragables || [], can);
    if (d) { this.plane.setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(this.v.clone()), d.point); const p = this.onPlane(e); this.ptr = { id: e.pointerId, h: d.obj.userData.drag, x: e.clientX, y: e.clientY, far: 0, p }; this.ptr.h.start?.(p); this.canvas.style.cursor = 'grabbing'; return; }
    this.ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, tap: this.hit(e, L.tapables || []) };
  }
  move(e) {
    const L = this.target, f = this.fingers.get(e.pointerId); if (f && this.fingers.size === 2) { const o = [...this.fingers].find(([k]) => k !== e.pointerId)[1], a = Math.hypot(f[0] - o[0], f[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); if (a > 10 && b > 10 && !this.ptr?.h) this.rig.wheel(a / b); } if (f) { f[0] = e.clientX; f[1] = e.clientY; }
    const p = this.ptr; if (p) { if (e.pointerId !== p.id) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.far += Math.hypot(dx, dy); if (p.h) { const q = this.onPlane(e); if (q) p.h.move?.(q, dx, dy); p.p = q || p.p; } else if (this.fingers.size < 2 && p.far > 6) this.rig.look(dx * 180 / Math.min(innerWidth, 900), dy * 180 / Math.min(innerHeight, 900)); return; }
    const now = performance.now(); if (now - this.hoverT < 60 || e.pointerType === 'touch' || !L) return; this.hoverT = now; const on = e.target === this.canvas, can = o => !o.userData.drag.can || o.userData.drag.can(), t = on && !this.hit(e, L.dragables || [], can) && this.hit(e, L.tapables || []); this.canvas.style.cursor = !on ? '' : this.hit(e, L.dragables || [], can) ? 'grab' : t ? 'pointer' : ''; L.hover?.(t ? t.obj : null);
  }
  up(e) { this.fingers.delete(e.pointerId); const p = this.ptr; if (!p || e.pointerId !== p.id) return; this.ptr = null; this.canvas.style.cursor = ''; if (p.h) p.h.end?.(p.p, p.far < 7); else if (p.far < 9 && p.tap) p.tap.obj.userData.tap(); }
}
