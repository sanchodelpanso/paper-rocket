// A look inside a part. The crane takes it off its wagon and holds it up in front of you, the light goes down behind it, it turns round once, and seen
// from behind it is cut open. What it does then is in acts.js; here is the stage for it: the way up and home again, the dark, the words and the one button.
import * as THREE from 'three';
import { makeItem, spread, grip, holdOf } from './pieces.js';
import { fitView } from './views.js';
import { ACTS } from './acts.js';
import { INSIDE } from './words.js';
import { HANG, SLING } from './crane.js';

export const SZ = 18.6;   // the plane it all happens in: metres south of the pad
const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, k) => a + (b - a) * k, V = new THREE.Vector3();

export class Inside {
  constructor(yard) { this.yard = yard; this.on = false; this.handles = []; this.dark = 0; this.space = 0; this.make(); }
  make() {
    const Y = this.yard; this.u = { uK: { value: 0 }, uSpace: { value: 0 }, uT: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) }, uMid: { value: new THREE.Vector2() } };
    // The dark: a wall behind the part and a floor under it, over everything else. Its pattern lies flat on the screen, so nobody sees the edge between them.
    const rows = [[3.2, 50], [3.2, 40], [3.2, 32], [3.2, 25], [3.2, 19], [3.2, 13.4], [9, 13.4], [18, 13.4], [32, 13.4], [54, 13.4]], g = new THREE.PlaneGeometry(1, 1, 10, rows.length - 1), at = g.attributes.position; for (let n = 0; n < at.count; n++) { const [y, z] = rows[Math.floor(n / 11)]; at.setXYZ(n, (n % 11 - 5) * 11, y, z); }
    this.back = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: `varying vec4 vC; void main() { vec3 transformed = position;
      #include <project_vertex>
      vC = gl_Position; }`, fragmentShader: `varying vec4 vC; uniform float uK, uSpace, uT; uniform vec2 uView, uMid; float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() { vec2 vP = (vC.xy / vC.w - uMid) * uView; float r = length(vP * vec2(0.75, 1.0)) / 17.0; vec3 c = mix(vec3(0.118, 0.255, 0.396), vec3(0.027, 0.071, 0.137), smoothstep(0.0, 1.0, r)); c = mix(c, vec3(0.006, 0.010, 0.034), uSpace); float a = uK * mix(0.80, 0.90, smoothstep(0.1, 0.8, r)); a = mix(a, uK, uSpace);
        for (int k = 0; k < 2; k++) { vec2 q = vP * (k == 0 ? 0.9 : 1.7), i = floor(q), f = fract(q) - 0.5; float s = h(i + float(k) * 17.0); if (s > 0.72) { vec2 o = vec2(h(i + 3.1), h(i + 7.7)) * 0.6 - 0.3; float d = length(f - o) / (k == 0 ? 0.9 : 1.7), w = (0.03 + 0.045 * fract(s * 91.0)) * (0.85 + 0.15 * sin(uT * (2.0 + 4.0 * s) + s * 60.0)), aa = length(fwidth(vP)) * 0.7; c += vec3(1.0, 0.95, 0.82) * (1.0 - smoothstep(w - aa, w + aa, d)) * uSpace; } }
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }` })); this.back.frustumCulled = false; this.back.renderOrder = -5; this.back.castShadow = this.back.receiveShadow = false; this.back.visible = false; Y.root.add(this.back);
    this.hang = new THREE.Group(); this.turn = new THREE.Group(); this.hang.add(this.turn); this.hang.visible = false; Y.root.add(this.hang); const b = this.box = new THREE.Group(); this.boxM = grip(1, 1, 1, b); this.boxM.position.y = 0; b.visible = false; Y.root.add(b); b.userData.drag = this.hand();
  }
  hand() {
    const I = this; return { can: () => I.phase === 'play', start(p) { I.held = true; I.act?.start?.(p); }, move(p, dx) { const m = dx * I.per; if (I.act?.drag) I.act.drag(m, p); else { I.spin = dx * 0.6; I.yaw += dx * 0.009; } }, end(p, tap) { I.held = false; I.act?.drop?.(tap); if (tap) I.press(true, true); } };
  }
  get L() { return this.yard.page; }
  get per() { return 2 * 17.4 * Math.tan(this.yard.camera.fov * PI / 360) / innerHeight; }   // metres for one pixel, where the part hangs

  // how: 'moon' tries the parachute out where there is no air
  open(id, how) {
    const Y = this.yard, L = this.L, T = Y.train, w = T.wagonOf(id); let q = T.next(id); this.temp = !q; if (q) T.take(q); else { q = makeItem(Y.view, id); q.g.position.set(0, 30, SZ); } q.state = 'show'; this.item = q; this.id = id; this.w = w; this.on = true; this.phase = 'up'; this.t = 0; this.yaw = 0; this.spin = 0; this.lean = 0; this.x = 0; this.lift = 0; this.told = 0; this.loose = false; this.held = false; this.done = false; this.moon = how === 'moon'; this.space = +this.moon; const token = this.token = {};
    this.grab = holdOf(id, q.size.r, ACTS[id].scale || 1); if (q.pair) { spread(q, -1); q.pair[1].visible = false; q.pair[0].position.x = 0; } this.from = q.g.position.clone(); this.a0 = q.g.rotation.y; const S = q.size; this.top = S.top; this.turn.add(q.g); q.g.position.set(0, 0, 0); q.g.rotation.set(0, 0, 0); q.g.visible = true; this.hang.visible = true; this.act = null; const box = ACTS[id].box; this.boxAt = box; this.scale = ACTS[id].scale || 1; this.y = Math.max(8.6, 5.2 - box[1]); Y.crane.Hwant = clamp(this.y + box[2] + 6, 16, 33.5); Y.crane.calm = 0.3;
    T.away = true; T.goal = -34; T.pace = 2; L.root.classList.add('yd-in'); L.say(''); L.play('servo', 0.25, 1.1); this.back.visible = true; this.words = INSIDE[how || id]; const o = ACTS[id]; this.home ||= L.button('left', { label: 'Back to the train', kind: 'quiet yd-tool', onClick: () => this.close() }); this.home.el.classList.add('yd-tool'); L.show(this.home, true);
    this.go?.el.remove(); L.keys = L.keys.filter(k => k !== this.go); this.go = null; if (o.label) { this.go = L.button('right', { label: o.label, key: 'Space', hold: !!o.hold, big: true, ...(o.hold ? { onDown: () => this.press(true), onUp: () => this.press(false) } : { onClick: () => this.press(true) }) }); this.go.el.classList.add('yd-tool', 'big'); this.go.enable(false); }
    L.lay = 0; Y.refit(1.25); Promise.all((o.models || []).map(n => Y.model(n))).then(M => { if (this.token !== token || !this.on) return; this.act = o.make(this, ...M); if (this.act.core) { this.act.core.visible = false; this.act.core.rotation.y = PI; this.turn.add(this.act.core); } });
  }
  // The one button. tap: the part itself was tapped
  press(on, tap = false) { if (this.phase !== 'play' || !this.act) return; if (tap && (!ACTS[this.id].label || ACTS[this.id].hold)) return; this.act.press?.(on); }
  // The second line, once the player has seen it happen.
  learn(sec = 0.5) { if (this.told) return; this.told = 1; this.tellT = sec; }
  shot() {
    const [w0, a, b, slim] = this.boxAt, y = this.y, w = innerWidth < innerHeight ? slim || w0 * 0.92 : w0; return fitView([[-w, y + a, SZ], [w, y + a, SZ], [-w, y + b, SZ], [w, y + b, SZ]], { d: 36, c: y + (a + b) / 2 + 1.2, pan: true, free: this.yard.rig.free, aspect: this.yard.rig.aspect });
  }
  // The place of a point of the part, in the yard's frame (while it hangs straight).
  point(x, y, z = 0, out = new THREE.Vector3()) { return out.set(this.x + x, this.y + this.lift + y, SZ + z); }

  update(dt) {
    const Y = this.yard, L = this.L; this.dark += ((this.on ? 1 : 0) - this.dark) * (1 - Math.exp(-dt * 5)); this.u.uK.value = this.dark; this.u.uSpace.value += (this.space - this.u.uSpace.value) * Math.min(1, dt * 8); this.u.uT.value += dt; this.back.visible = this.dark > 0.02; if (!this.on) return; this.frame(); this.t += dt; const t = this.t, H = this.hang, S = SLING;
    if (this.phase === 'up') {
      const u = clamp(t / 0.95, 0, 1), e = smooth(u), up = 1 - (1 - u) ** 2.4; H.position.set(lerp(this.from.x, 0, e), lerp(this.from.y, this.y, this.temp ? e : up) + this.top + S, lerp(this.from.z, SZ, e)); this.turn.position.y = -(this.top + S); this.turn.rotation.y = lerp(this.a0, 0, e); this.item.g.scale.setScalar(lerp(1, this.scale, e)); this.top = lerp(this.item.size.top, this.item.size.top * this.scale, e); if (t > 0.3 && !this.said) { this.said = true; L.say(this.words[0]); } 
      if (u >= 1 && this.act) { this.phase = this.act.core ? 'turn' : 'play'; this.t = 0; this.begun = false; if (this.act.core) L.play('servo', 0.22, 1.5); } }
    else if (this.phase === 'turn') { const u = clamp(t / 0.75, 0, 1); this.turn.rotation.y = PI * smooth(u); if (u > 0.5 && !this.act.core.visible) { this.act.core.visible = true; this.item.g.visible = false; if (this.act.top) this.top = this.act.top; L.play('pop', 0.35, 0.9); } if (u >= 1) { this.phase = 'play'; this.t = 0; this.begun = false; } this.hold(); }
    else if (this.phase === 'play') {
      if (!this.begun) { this.begun = true; this.go?.enable(true); this.go?.el.classList.add('yd-ready'); this.handles = [this.box]; Y.handles(); this.act.begin?.(); } if (!this.act.core && !this.act.drag) { if (!this.held) { this.spin *= Math.exp(-dt * 2.4); this.yaw += this.spin * dt; } this.turn.rotation.y = this.yaw; } this.act.update?.(dt, t); this.hold();
      if (this.told && (this.tellT -= dt) < 0 && !this.done) { this.done = true; this.go?.el.classList.remove('yd-ready'); L.say(this.words[1]); }
    }
    this.grab.a = this.turn.rotation.y; if (this.loose) Y.crane.idle(dt); else Y.crane.to(V.set(H.position.x, H.position.y + HANG, H.position.z), this.grab); Y.crane.tilt = this.loose ? 0 : this.lean;
    const [w, a, b] = this.boxAt; this.box.visible = this.phase === 'play'; this.box.position.set(this.x, this.y + (a + b) / 2, SZ); this.boxM.scale.set(w * 2, b - a, 3);
  }
  // How many metres the picture shows beside and over its middle, at the wall, and where the part hangs in it.
  frame() { const cam = this.yard.camera, h = 41 * Math.tan(cam.fov * PI / 360), p = V.set(0, this.y, SZ).applyMatrix4(this.yard.M).project(cam); this.u.uView.value.set(h * cam.aspect, h); this.u.uMid.value.set(clamp(p.x, -1, 1), clamp(p.y, -1, 1)); }
  hold() { this.hang.position.set(this.x, this.y + this.lift + this.top + SLING, SZ); this.hang.rotation.z = this.lean; this.turn.position.y = -(this.top + SLING); }

  // Home again: the part flies to its wagon, the train comes back.
  close() {
    if (!this.on) return; const Y = this.yard, L = this.L, q = this.item; this.token = null; this.on = false; this.act?.end?.(); this.act?.core?.removeFromParent(); this.act = null; this.phase = null; this.said = false; this.handles = []; this.box.visible = false; q.g.visible = true; q.g.updateWorldMatrix(true, false); q.g.getWorldPosition(V).applyMatrix4(Y.inv); Y.root.add(q.g); q.g.position.copy(V); q.g.rotation.set(0, 0, 0); q.g.scale.setScalar(1); this.hang.visible = false; this.hang.rotation.z = 0; this.lean = 0; this.space = 0; if (q.pair) { q.pair[1].visible = true; q.wide = undefined; spread(q, -1); } Y.crane.calm = 0; Y.crane.tilt = 0;
    if (!q.g.parent.visible) q.g.parent.visible = true; Y.train.away = false; Y.train.goal = this.w ? this.w.s : 0; Y.train.pace = 2.7; L.show(this.home, false); if (this.go) { this.go.release?.(); this.go.el.remove(); L.keys = L.keys.filter(k => k !== this.go); this.go = null; } L.untag('act'); L.hold(-1); L.play('click', 0.4, 0.9); Y.crane.Hwant = Y.jib(); if (Y.mode === 'inside') { Y.work.home(q, this.temp); Y.back(1.2); Y.talk(null); } else q.g.removeFromParent();
  }
  key(e) { void e; }
  dispose() { if (this.on) { this.act?.end?.(); this.act?.core?.removeFromParent(); this.item?.g.removeFromParent(); this.on = false; } for (const o of [this.back, this.hang, this.box]) o.removeFromParent(); this.back.geometry.dispose(); this.back.material.dispose(); this.boxM.geometry.dispose(); }
}
