// The propeller: Tomi's paper plane gets one, with a rubber band to turn it. It stands on the stage, tied to a post by three strands of thread. The blades are flat at first: they spin like mad and nothing pulls.
// The player twists them until the pull tears the thread, strand by strand; then it flies out of the door and climbs, and pops balloons until the band is empty. So who turns the propeller of a real plane? On to the engine.
// No stamps, no way to lose. Pull, speed and the air come from sim/propeller.js: the arrow, the smoke, the sound and the thread all show the same numbers.
import * as THREE from 'three';
import { run, Climb, PROP, STRANDS, HOLDS, MASS, OUT, BALLOONS } from '../../sim/propeller.js';
import { Glide } from '../../sim/paper.js';
import { after } from '../rig.js';
import { Smoke } from '../air.js';
import { Trail } from '../../why/lines.js';
import { Arrow, matte, mesh, paint } from '../things.js';
import { balloon, Confetti } from '../fair.js';
import { paperPlane, pose, NOSE, TAIL } from '../paperPlane.js';
import { narrator } from '../../story/narrator.js';
import * as W from '../../ui/widgets.js';
import { pullKeys } from '../../platform/input.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, V3 = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, D = Math.PI / 180;
const Z0 = 4.6, BIG = 2, HUB = NOSE + 0.022, R = PROP.R * BIG, WEIGHT = MASS * 9.81, POST = 3.42, SLOW = 0.13, NOTES = [523.25, 587.33, 659.26, 783.99, 880, 1046.5], COLORS = ['#e8483a', '#f3c13a', '#3f8fd6', '#6fbf4a', '#ef8fb0', '#e8483a'];   // BIG: how much bigger than it is the plane is drawn · SLOW: the turning blades are shown so much slower, or one would see only a blur

// Two blades on a hub. Each can be twisted about its own length. y: along the blade, x: forward, z: the way it moves.
function propeller() {
  const g = new THREE.Group(), red = paint('#e0452f', { side: THREE.DoubleSide, emissive: '#e0452f', emissiveIntensity: 0.12 }), tip = paint('#fff3d6', { side: THREE.DoubleSide, emissive: '#fff3d6', emissiveIntensity: 0.12 }), blades = [], n = 14, m = 7;
  const part = (from, to, mat) => { const pos = [], ix = []; for (let i = 0; i <= n; i++) { const u = mix(from, to, i / n), y = PROP.hub * 0.6 + u * (PROP.R - PROP.hub * 0.6), c = 0.046 * (0.42 + 0.58 * soft(0, 0.42, u)) * Math.sqrt(Math.max(0.02, 1 - soft(0.8, 1.04, u) ** 2)); for (let j = 0; j <= m; j++) { const q = j / m - 0.42; pos.push(0.10 * c * (1 - (2 * (j / m) - 1) ** 2), y, -q * c); } } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(ix); geo.computeVertexNormals(); return new THREE.Mesh(geo, mat); };
  for (const s of [0, 1]) { const arm = new THREE.Group(), b = new THREE.Group(); arm.rotation.x = s * Math.PI; b.add(part(0, 0.80, red), part(0.80, 1, tip)); arm.add(b); g.add(arm); blades.push(b); }
  const brass = paint('#d9a441', { metalness: 0.5, roughness: 0.3 }); mesh(new THREE.SphereGeometry(0.0125, 16, 12).scale(1.3, 1, 1), brass, g); mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 10).rotateZ(Math.PI / 2).translate(-0.022, 0, 0), brass, g); g.userData.twist = v => { for (const b of blades) b.rotation.y = v * D; }; return g;
}
// The rubber band under the keel: two strands wound round each other.
function band() { const g = new THREE.Group(), mat = matte('#b5452f'), L = HUB - 0.05 - (TAIL + 0.05); for (const s of [0, Math.PI]) { const P = []; for (let i = 0; i <= 120; i++) { const u = i / 120, a = u * 34 + s, r = 0.0052 * Math.sin(Math.PI * clamp(u, 0.02, 0.98)) ** 0.35; P.push(new THREE.Vector3(TAIL + 0.05 + u * L, Math.cos(a) * r, Math.sin(a) * r)); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 160, 0.0034, 6), mat, g); } return g; }
// What it stands on: a board, a fork that carries the keel, and the post with a brass hook that holds the thread.
function bench(parent, y) {
  const wood = matte('#c08a52'), dark = matte('#8a5a34'), brass = paint('#d9a441', { metalness: 0.5, roughness: 0.3 }), box = (w, h, d, x, yy, z, m = wood) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m, parent); o.position.set(x, yy, z); return o; };
  box(0.46, 0.07, 1.7, 0, 0.135, 4.05, dark); box(0.09, y - 0.30, 0.09, 0, (y - 0.30) / 2 + 0.15, Z0 - 0.08); for (const s of [-1, 1]) { const f = box(0.022, 0.17, 0.07, s * 0.045, y - 0.10, Z0 - 0.08); f.rotation.z = -s * 0.32; }
  box(0.10, y + 0.02, 0.10, 0, (y + 0.02) / 2 + 0.12, POST - 0.06); mesh(new THREE.SphereGeometry(0.075, 16, 12), brass, parent).position.set(0, y + 0.19, POST - 0.06); mesh(new THREE.TorusGeometry(0.030, 0.008, 8, 20), brass, parent).position.set(0, y, POST + 0.018);
}

// The air: a disc that sucks it in from the front and throws it back, with the twist it takes along. Colour: how hard it presses, less in front of the blades, more behind them.
const FLOW = /* glsl */`
  uniform vec4 uDisc, uFlow; uniform float uT;   // uDisc: middle, radius · uFlow: how fast it is thrown, how much it is turned, how much is only stirred, the draught there always is
  float soot(vec3 p) { return sin(p.x * 23.0 + uT * 7.0) * sin(p.y * 19.0 - uT * 5.3 + 1.7) * sin(p.z * 17.0 + uT * 6.1 + 0.6); }
  vec4 wind(vec3 p) {
    vec3 q = p - uDisc.xyz; float R = uDisc.w, s = -q.z, r = length(q.xy), root = sqrt(s * s + R * R), k = 1.0 + s / root, tube = R * 1.08 / sqrt(max(k, 0.18)), in_ = 1.0 - smoothstep(tube * 0.86, tube * 1.22, r), v = uFlow.x * k * in_;
    vec3 o = vec3(0.0, 0.0, -uFlow.w - v); o.xy -= q.xy * 0.5 * uFlow.x * R * R / (root * root * root) * in_;
    float back = smoothstep(-0.02, 0.05, s) * in_; o.xy += vec2(-q.y, q.x) * uFlow.y * back * exp(-s * 0.55);
    float mess = uFlow.z * exp(-dot(q, q) / (R * R * 5.0)); vec3 e = vec3(soot(p), soot(p.yzx + 3.1), soot(p.zxy + 7.7)); o += e * mess * 2.6;
    float press = (s < 0.0 ? -1.0 : 1.0) * (1.0 - abs(s) / root) * in_ * uFlow.x * 1.25; return vec4(o, mess > 0.42 ? 10.0 : press);
  }`;

export default {
  title: 'The propeller', view: { at: [0, 1.62, 5.0], w: 1.5, h: 0.95, az: -44, el: 7, fov: 34 },
  build(L) {
    const G = L.G, tall = innerWidth < innerHeight, touch = matchMedia('(pointer: coarse)').matches, plane = L.add(paperPlane()), prop = propeller(), rubber = band(), party = new Confetti(L.fx, 320), tell = (id, html) => { const t = narrator.say(id); L.say(html || t); };
    L.root.classList.add('paper'); const skip = W.el('<button data-t="skip">Skip</button>'); W.tap(skip, () => G.propelled()); L.root.querySelector('.gl-tools').prepend(skip); L.root.querySelector('[data-t=slow]').remove();
    prop.position.x = HUB; prop.scale.setScalar(1); plane.add(prop, rubber); rubber.position.y = -0.024; bench(L.set, OUT.y); G.box = 5; G.focus.set(0, 1.5, 4.6).applyMatrix4(G.M);
    // S.mode: 'stand' (tied down) or 'fly' (S.way). pull: in weights of the plane · strands: how much each one has had to bear (seconds of HOLDS) · w: turns of the blades (radians a second)
    const S = { mode: 'stand', at: V3(0, OUT.y, Z0), dir: V3(0, 0, 1), roll: 0, twist: 0, want: 0, w: 0, spin: 0.4, on: false, pull: 0, flow: 0, loose: 0, band: 1, bear: [0, 0, 0], left: 3, hits: 0, row: 0, tense: 0, fwd: 0 }, front = V3(0, 0, 0), tmp = V3(0, 0, 0);
    const u = { uDisc: { value: new THREE.Vector4(0, OUT.y, Z0 + HUB * BIG, R) }, uFlow: { value: new THREE.Vector4(0, 0, 0, 0.26) }, uT: { value: 0 } }, from = Array.from({ length: 11 }, (_, i) => V3(0, OUT.y + (i - 5) * 0.047, Z0 + HUB * BIG + 0.42));
    const smoke = L.fx.add(new Smoke(L.fx, { glsl: FLOW, uniforms: u, from, points: 220, every: 1 / 52, width: 0.0055, grow: 0.004, alpha: 0.92 })); smoke.on = false; smoke.mesh.visible = false;
    const pull = new Arrow(L.set, '#35b26b', { r: 0.02, k: 0.30 }), ring = L.fx.add(new Trail(L.fx, { color: '#ffe08a', w: 0.006, px: 1.6, max: 200, fade: 0.9, alpha: 0 })), wake = [1, -1].map(() => L.fx.add(new Trail(L.fx, { w: 0.010, px: 1.5, max: 420, fade: 4, alpha: 0 })));

    // ---------- The thread: three strands of little cylinders ----------
    const SEG = 12, yarn = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), matte('#d8453a'), 3 * SEG), q = new THREE.Quaternion(), UP = V3(0, 1, 0), M4 = new THREE.Matrix4(), a = V3(0, 0, 0), b = V3(0, 0, 0), sc = V3(0, 0, 0); yarn.frustumCulled = false; L.add(yarn);
    const curl = [0, 0, 0], strand = (k, f, out, t) => { const gone = curl[k], len = 1 - 0.55 * gone, tight = S.tense, hum = tight * 0.0045 * Math.sin(t * 70 + k) * Math.sin(Math.PI * f), sag = (0.13 + 0.03 * k) * (1 - tight) * (1 - gone); const z0 = POST + 0.03, z1 = S.mode === 'stand' ? S.at.z + TAIL * BIG : z0 + 0.5, x = (k - 1) * 0.012 * Math.sin(Math.PI * f); out.set(x + gone * 0.05 * (k - 1) * f, OUT.y - sag * 4 * f * (1 - f) + hum - gone * f * f * 0.42, z0 + (z1 - z0) * f * len * (1 - 0.5 * gone * f)); };
    const spinYarn = t => { let i = 0; for (let k = 0; k < 3; k++) { strand(k, 0, a, t); for (let j = 1; j <= SEG; j++, i++) { strand(k, j / SEG, b, t); tmp.subVectors(b, a); const l = tmp.length(); q.setFromUnitVectors(UP, tmp.divideScalar(l || 1)); yarn.setMatrixAt(i, M4.compose(a.clone().add(b).multiplyScalar(0.5), q, sc.set(0.0042, l * 1.04, 0.0042))); a.copy(b); } } yarn.instanceMatrix.needsUpdate = true; };

    // ---------- Balloons ----------
    const balls = BALLOONS.map(([x, y], i) => { const o = balloon(COLORS[i], { r: 0.5, up: 1.4 }); L.add(o); o.position.set(0, y - 1.4, Z0 + x); o.visible = false; return o; });
    const press = v => { if (S.mode !== 'fly') v = false; if (v && !S.hold) L.play('puff', 0.14, 1.7); S.hold = v; }, lift = L.button('right', { label: 'Nose up', hold: true, key: 'Space', kind: 'gold big', onDown: () => press(true), onUp: () => press(false) }); L.show(lift, false);
    const twist = L.slider('right', { label: 'Twist the blades', min: 0, max: 60, value: 0, step: 1, keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'], fmt: v => v < 1 ? 'flat' : `${v.toFixed(0)}°`, ends: ['flat', 'steep'], onChange: v => { S.want = v; S.touched = true; } }); twist.pace = 0.3; L.show(twist, false);
    const onDown = e => { if (e.target !== G.canvas) return; if (S.mode === 'fly') press(true); else S.hurry = true; }, onUp = () => { if (!lift.down && !S.keyed) press(false); }; addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
    const said = (sec = 1.2) => (narrator.over && L.st > sec) || (S.hurry && L.st > 0.8), score = () => L.score(S.mode === 'fly' ? `<em>${S.hits}<small> of ${BALLOONS.length} balloons</small></em>` : `<b>Pull</b> <em>${S.shown = Math.max(0, S.pull).toFixed(1)}<small>× its own weight</small></em>`);
    const nose = () => front.set(S.at.x, S.at.y, S.at.z).addScaledVector(S.dir, HUB * BIG);

    // One strand after the other gives way.
    const tug = (dt, t0) => {
      const k = 3 - S.left; if (k > 2) return; const over = S.pull > STRANDS[k]; S.bear[k] = clamp(S.bear[k] + (over ? dt : -dt * 0.5), 0, HOLDS); if (S.bear[k] < HOLDS) return;
      S.left--; L.tween(0.35, e => { curl[k] = e; }); L.play('tick', 0.5, 0.8 + 0.2 * k); L.play('pop', 0.28, 1.5 - 0.2 * k); L.chime(NOTES[k * 2], 0.18, 1); L.rig.shake = 0.5 + 0.3 * k; L.pop(S.left ? 'Pling!' : 'Snap!', tmp.set(0, OUT.y + 0.05, POST + 0.45)); S.jerk = 1; S.rang = t0;
    };
    const news = n => {
      if (n[0] === 'balloon') { const [, i, ok] = n, o = balls[i]; if (ok) { S.hits++; o.userData.ball.visible = false; o.userData.string.visible = false; L.play('pop', 0.48, 0.9 + 0.06 * S.row); L.chime(NOTES[Math.min(S.row++, 5)], 0.24, 1.6); party.burst(tmp.set(0, o.position.y + 1.4, o.position.z), 34, { up: 1.6, wide: 1.9, size: 0.03, floor: -9 }); } else { S.row = 0; L.play('miss', 0.25); } score(); }
      if (n[0] === 'gust') { L.play('puff', 0.6, 0.8); L.pop('Whoosh!', S.at); }
    };

    // ---------- Every frame ----------
    const glide = new Glide(), look = (w, h, az, ahead = 0, dy = 0, sec = 1.6, el = 6, fov = 40) => { S.view = { at: S.at.toArray(), w, h, az, el, fov }; S.ahead = ahead; S.dy = dy; follow(0); L.rig.go(S.view, sec); }, goal = [0, 0, 0], follow = dt => { const v = S.view?.at; if (!v) return; [S.at.x, Math.max(S.at.y + S.dy, 1.5), S.at.z + S.ahead].forEach((g, i) => { v[i] = dt ? after(v[i], goal[i], g, 9, dt) : g; goal[i] = g; }); };
    // First the plane flies on, then the camera looks for it, then everything else is drawn round it.
    const fly = () => { const p = glide.at(S.way.p); S.at.set(0, p.y, Z0 + S.fwd * Math.max(0, 1 - p.x) + p.x); S.dir.set(0, Math.sin(p.th), Math.cos(p.th)); }; L.rig.ahead = real => { if (S.mode === 'fly') { glide.run(real * (S.rate ?? 1), S.way.p, h => S.way.step(h, S.hold)); fly(); } if (S.view && real > 0) follow(real); };
    const M = {
      S, twist, press, skip, BALLOONS, STRANDS,
      key(e, on) { if (S.mode === 'fly' && pullKeys().includes(e.code)) { S.keyed = on; press(on || lift.down); } else if (on && !e.repeat && e.code === 'Space' && S.mode !== 'fly') S.hurry = true; },
      update(dt, t, real) {
        S.twist += clamp(S.want - S.twist, -90 * real, 90 * real); prop.userData.twist(S.twist); const free = S.on && (S.mode === 'stand' || S.way.band > 0), at = Math.round(S.twist * 2) / 2; if (S.at0 !== at) { S.at0 = at; S.run = run(at); }
        const to = free ? S.run : { w: 0, pull: 0, flow: 0, loose: 0 }, e = Math.min(1, real * (S.on ? 3.2 : 1.6)); S.w = mix(S.w, S.idle ? TAU * 0.42 / SLOW : to.w, e); const pw = S.run.w ? clamp(S.w / S.run.w, 0, 1.2) ** 2 : 0; S.pull = mix(S.pull, free ? to.pull / WEIGHT * pw : 0, Math.min(1, real * 7)); S.flow = mix(S.flow, to.flow, e); S.loose = mix(S.loose, to.loose, e);
        S.spin -= S.w * SLOW * real; prop.rotation.x = -S.spin; rubber.rotation.x = -S.spin * 0.5; const wound = S.mode === 'fly' ? S.way.band : 1; rubber.scale.set(1, 0.45 + 0.55 * wound, 0.45 + 0.55 * wound);
        // On the bench: the thread gets tight, the plane leans into it. In the air: as computed.
        if (S.mode === 'stand') { S.tense = mix(S.tense, soft(0.05, 0.5, S.pull) * (S.left ? 1 : 0), Math.min(1, real * 6)); S.fwd = mix(S.fwd, 0.07 * S.tense + 0.05 * (3 - S.left), Math.min(1, real * 8)); S.jerk = (S.jerk || 0) * Math.exp(-real * 5); const j = S.jerk * Math.sin((t - (S.rang || 0)) * 40) * 0.012, sh = 0.0022 * clamp(S.pull, 0, 1.7); S.at.set(sh * Math.sin(t * 61), OUT.y + sh * Math.sin(t * 47 + 1), Z0 + S.fwd + j); S.dir.set(0, 0.02 * Math.sin(t * 33) * sh * 100 * 0.2, 1).normalize(); if (S.game) { tug(real, t); if (S.shown !== Math.max(0, S.pull).toFixed(1)) score(); } }
        else { for (const n of S.way.news.splice(0)) news(n); fly(); S.tense *= Math.exp(-real * 6.3); }
        pose(plane, S.at, S.dir, S.roll); plane.scale.setScalar(BIG); spinYarn(t); party.update(real); balls.forEach((o, i) => { if (!o.visible) return; const next = S.mode === 'fly' && S.way.next === i, m = o.userData.ball.material; o.rotation.z = Math.sin(t * 0.9 + i) * 0.05; m.emissiveIntensity = next ? 0.35 + 0.25 * Math.sin(t * 8) : 0.12; if (o.userData.k !== undefined) o.scale.setScalar(o.userData.k); });
        nose(); u.uDisc.value.set(front.x, front.y, front.z, R); u.uFlow.value.set(S.flow * 0.78, S.flow * 3.2 + S.loose * 5, soft(0.45, 1, S.loose) * (free ? 1 : 0), 0.26); u.uT.value = t; smoke.on = S.smoke && S.mode === 'stand'; if (S.mode === 'fly' && smoke.mesh.visible && (S.clear = (S.clear || 0) + real) > 1.2) smoke.mesh.visible = false;
        pull.show(S.pull > 0.08 && S.arrow); if (S.pull > 0.08 && S.arrow) pull.set(tmp.copy(front).addScaledVector(S.dir, 0.05), 0, S.pull * S.dir.y, S.pull * S.dir.z);
        // The tip of a blade draws its circle; in the air the wing tips draw their way.
        const v = S.idle ? 0.85 : 0; ring.alpha += (v - ring.alpha) * Math.min(1, real * 4); if (S.idle) { const s = S.spin; ring.add(front.x - Math.sin(-s) * R * 0.96 * -1, front.y + Math.cos(s) * R * 0.96, front.z, 0.008); }
        wake.forEach((w, i) => { w.alpha += ((S.mode === 'fly' ? 0.65 : 0) - w.alpha) * Math.min(1, real * 3); if (S.mode === 'fly' && real > 0) { tmp.set(TAIL + 0.03, 0.018, i ? -0.12 : 0.12).multiplyScalar(BIG).applyQuaternion(plane.quaternion).add(plane.position); w.add(tmp.x, tmp.y, tmp.z, 0.18); } });
        if (S.mode === 'fly') { G.near = 0.16; G.box = 16; G.focus.set(S.at.x, 0.5, S.at.z).applyMatrix4(G.M); }
        const turns = S.w / TAU; L.loop('fan', S.idle ? 0 : clamp(turns / 40, 0, 1) * 0.13 + clamp(S.pull, 0, 1.7) * 0.05, 0.7 + turns * 0.036, 0.08); L.loop('wind', S.mode === 'fly' ? 0.09 : clamp(S.flow * 0.05, 0, 0.07), 0.9, 0.2);
      },
      dispose() { L.rig.ahead = null; removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); balls.forEach(o => o.traverse(m => { if (m.isMesh) m.material.dispose(); })); },
    };
    const hold = touch ? 'Hold the button' : 'Hold <b>Space</b>', far = tall ? 0.62 : 1, sign = (id, html, dz, col) => L.tag(id, html, () => tmp.set(0, OUT.y + R + 0.03, Z0 + HUB * BIG + dz).clone(), { side: 't', col });
    L.script([
      { id: 'blade', enter: () => { S.idle = true; look(1.15 * far, 0.72, -38, 0.42, 0, 0, 8, 32); L.cloth(true, 1.2); tell('blade', 'Your paper plane, with a <b>propeller</b>. Every blade is <b>a little wing</b>. It just flies in circles!'); }, until: () => said(3), leave: () => { S.hurry = false; } },
      { id: 'twist', enter: () => { S.idle = false; S.on = S.smoke = S.arrow = S.game = true; smoke.reset(); smoke.mesh.visible = true; S.rub = 0; look((tall ? 1.2 : 1.85), 1.05, -44, 0.06, -0.02, 1.6, 8, 34); L.play('starter', 0.12, 2); tell('knife', 'But these blades are <i>flat</i>. They cut the air like a knife, and nothing pulls. <b>Twist them!</b>'); L.show(twist, true); score(); },
        update: () => {
          if (!S.tugged && S.left < 3 && (narrator.over || S.left < 2)) { S.tugged = true; tell('tug', 'Now they <b>throw the air back</b>, and that pulls the plane forward! <b>Tear the thread!</b>'); sign('less', 'presses less', 0.10, '#8fd0ff'); sign('more', 'presses more', -0.17, '#ff9d84'); L.tags.get('more').side = 'b'; L.wait(6).then(() => L.untag('less', 'more')); }
          S.over = S.twist > 32 ? (S.over || 0) + 1 : 0; if (S.over > 40 && !S.steep && narrator.over) { S.steep = true; tell('steep', '<u>Too steep!</u> Now they only stir the air. <b>Back a little!</b>'); }
        }, hint: () => S.touched ? 'Look for the twist with the <b>longest green arrow</b>, and hold it there.' : `Move the slider${touch ? '' : ', or press <b>→</b>'}: it twists the blades.`, after: 11, until: () => S.left === 0, leave: () => { L.show(twist, false); L.untag(); S.want = 17; S.game = false; } },
      { id: 'out', enter: () => {
        S.mode = 'fly'; S.way = new Climb(); S.rate = 0.35; L.cloth(false, 0.7); tell('snap'); L.shout('Off it goes!', 'good', 1.6); look(tall ? 4 : 5.5, 2.8, -26, 0.8, 0.1, 0.9, 7, 46); L.show(lift, true); score(); G.assets?.play?.('flight'); balls.forEach((o, i) => { o.userData.k = 0.01; o.visible = true; L.wait(0.15 + i * 0.12).then(() => { L.tween(0.4, k => { o.userData.k = Math.max(0.01, k * (1 + 0.3 * Math.sin(k * Math.PI))); }); }); });
      }, update: () => { S.rate = L.st < 1.1 ? 0.35 : 1; if (!S.side && S.at.z > 9.5) { S.side = true; look(tall ? 6 : 10, 5.6, tall ? -34 : -62, tall ? 1.6 : 2.4, 0.5, 1.6, 6, 46); } if (!S.told && narrator.over && L.st > 1.4) { S.told = true; narrator.say('climb'); L.say(`${hold}: up it goes. <b>Let go:</b> level. Pop the balloons!`); } if (S.told && narrator.over && L.st > 8) L.say(''); }, until: () => S.way.over, leave: () => { L.show(lift, false); S.hold = false; } },
      { id: 'empty', enter: () => { const all = S.hits === BALLOONS.length; L.score(null); if (S.hits > 3) { L.shout(all ? 'All six!' : `${S.hits} balloons!`, all ? 'ace' : 'good', 2); L.play(all ? 'win' : 'checkpoint', 0.5); } tell('empty', 'The rubber band is <u>empty</u>. A real plane needs something stronger. <b>Something with fire!</b>'); S.rate = 0.6; look(tall ? 3 : 4.4, 2.6, tall ? -34 : -58, 0.6, 0, 2.2, 5, 42); }, until: () => said(2.6), leave: () => { G.propelled(); } },
      { id: 'over' },
    ]); return M;
  },
};
