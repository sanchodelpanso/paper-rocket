// Why don't satellites fall down? Newton's cannon on a mountain that is taller than the air. Slow balls land; at the right speed the ground curves
// away as fast as the ball falls, it comes round the whole Earth, and the cannon has to duck. Frame: orbit (km, middle of the Earth).
import * as THREE from 'three';
import { mesh, paint, matte, Arrow } from '../../garage/things.js';
import { cannon } from '../props.js';
import { Cotton } from '../../view/cotton.js';
import { Trail, circle, fall, pathOf } from '../lines.js';
import { G0, R, clamp, smooth } from '../../sim/planet.js';
import { SPACE } from '../../sim/orbit.js';

const GM = G0 * R * R, RE = R / 1000, SKY = SPACE / 1000 /* how high the air reaches, km: mountain, cannon and picture grow with it */, AIR = RE + SKY, TOP = RE + 1.2 * SKY, kmh = v => Math.round(v * 3.6 / 10) * 10, TAU = Math.PI * 2;

// A mountain with a flat top, faceted like the ones on the land. rows: height over the ground, half its width (km).
function mountain() {
  const rnd = i => { const x = Math.sin(i * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); }, N = 26, rows = [[-1.1, 2.9], [-0.25, 1.85], [0.15, 1.2], [0.5, 0.78], [0.85, 0.5], [1.08, 0.34], [1.1, 0.3]].map(([y, w]) => [RE + y * SKY, w * SKY]), P = [], C = [], col = (y, k) => new THREE.Color(y > RE + (0.62 + (k - 0.5) * 0.5) * SKY ? '#f5f7fb' : y > RE + 0.25 * SKY ? (k > 0.5 ? '#a08b78' : '#8d7a6a') : k > 0.45 ? '#7f8f55' : '#94845f'), at = (r, i) => { const [y, w] = rows[r], a = (i + (r % 2) * 0.5) / N * TAU, k = r < 5 ? 1 + (rnd(r * 31 + i % N) - 0.5) * 0.34 + Math.sin(a * 5 + 1) * 0.12 : 1; return [Math.cos(a) * w * k, y + (r < 5 && r ? (rnd(r * 17 + i % N + 50) - 0.5) * 0.18 * SKY : 0), Math.sin(a) * w * k]; };
  const tri = (a, b, c, k) => { P.push(...a, ...b, ...c); const q = col((a[1] + b[1] + c[1]) / 3, k); for (let i = 0; i < 3; i++) C.push(q.r, q.g, q.b); };
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < N; i++) { const a = at(r, i), b = at(r, i + 1), c = at(r + 1, i), d = at(r + 1, i + 1), k = rnd(r * 7 + i); if (r % 2) { tri(a, c, d, k); tri(a, d, b, 1 - k); } else { tri(a, c, b, k); tri(b, c, d, 1 - k); } }
  for (let i = 0; i < N; i++) { const r = rows.length - 1; tri(at(r, i), [0, RE + 1.1 * SKY, 0], at(r, i + 1), 0.9); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return mesh(g, matte('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), null);
}
export default {
  frame: 'orbit', hour: 6.6, title: 'Why don’t satellites fall down?', limit: [50, 14, 40],
  view: { at: [0.75 * SKY, RE + 0.95 * SKY, 0], w: 5.2 * SKY, h: 3.7 * SKY, az: -14, el: 9, fov: 34 },
  take: '<b>They do fall, all the time!</b> But they fly sideways so fast that the round Earth curves away below them.',
  build(L) {
    const S = { v: 125, shots: 0, landed: 0, ball: null, duck: 0, far: 0, orbit: false, laps: 0, up: 0, duckT: 0, kick: 0 }, hill = L.add(new THREE.Group()); hill.add(mountain()); const C = { g: new THREE.Group().add(cannon()) }; C.g.children[0].scale.setScalar(SKY); C.g.position.set(0, TOP + 0.02 * SKY, 0); hill.add(C.g);
    const ballM = mesh(new THREE.SphereGeometry(1, 24, 16), paint('#ff5a3c', { roughness: 0.3, emissive: '#ff5a3c', emissiveIntensity: 0.35 }), null); ballM.visible = false; L.add(ballM); const puffs = new Cotton(L.set, 90, { plain: true }), down = new Arrow(L.set, '#ff6a4a', { r: 0.08 }); down.show(false);
    const air = L.fx.add(new Trail(L.fx, { color: '#a9dcff', w: 9, px: 1.2, dash: 0.5, alpha: 0 })); air.set(circle(AIR, 240)); const on = L.fx.add(new Trail(L.fx, { color: '#ffffff', w: 26, px: 1.4, dash: 0.34, max: 4, alpha: 0 })), old = []; let trail = null;
    const speed = L.slider('left', { label: 'How fast', min: 50, max: 480, value: 125, step: 1, fmt: v => kmh(v), unit: ' km/h', keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'], ends: ['slow', 'very fast'] }), fire = L.button('right', { label: 'Fire!', key: 'Space', kind: 'gold big', hold: true, onDown: () => shoot() }); L.show(speed, false);
    const top = L.def.view, whole = h => ({ at: [0.3, clamp(0.75 - (h - 36) * 0.03, 0, 0.75), 0], w: h * 1.05, h, az: -10, el: 9, fov: 34 });
    function shoot() {
      if (L.G.leaving) return; if (S.shots && speed.el.classList.contains('gone')) return; const v = S.v = speed.value; if (trail) { trail.color('#cfd9ea'); trail.u.uDash.value = 0.22; trail.alpha = 0.55; trail.u.uFade.value = 0; old.push(trail); if (old.length > 4) L.fx.remove(old.shift()); }
      trail = L.fx.add(new Trail(L.fx, { color: '#ffffff', w: 34, px: 1.9, max: 1400 })); S.shots++; S.ball = { x: 0.53 * SKY, y: TOP + 0.02 * SKY, vx: v, vy: 0, a: 0, a0: Math.atan2(0.53 * SKY, TOP), t: 0, on: true, v }; S.path = pathOf(S.ball, GM); S.kick = 1; trail.add(S.ball.x, S.ball.y, 0); L.play('whoomph', 0.6, 1.1); L.rig.shake = 0.5; for (let i = 0; i < 12; i++) puffs.spawn(0.6 * SKY, TOP + 0.02 * SKY, 0, (0.5 + Math.random() * 1.1) * SKY, (Math.random() - 0.5) * 0.5 * SKY, (Math.random() - 0.5) * 0.5 * SKY, (0.05 + Math.random() * 0.05) * SKY, 1 + Math.random() * 0.6, i % 4 ? '#ffffff' : '#ffe2b0', { grow: 3, drag: 2.6 });
      S.orbit = S.path.lo > RE + 0.02; S.gone = S.path.e >= 1; S.told = 0; S.far = 0; S.lapT = 0; S.duckT = 0; if (S.free || L.stepId === 'more') L.say(S.orbit && !S.gone ? 'It falls… and falls…' : '');
    }
    const land = b => {
      b.on = false; S.landed++; const a = b.a, l = Math.hypot(b.x, b.y), ux = b.x / l, uy = b.y / l; ballM.position.set(ux * RE, uy * RE, 0); for (let i = 0; i < 14; i++) { const q = Math.random() * TAU, s = 0.35 + Math.random() * 0.5; puffs.spawn(ux * RE, uy * RE, 0, ux * 0.8 + Math.cos(q) * s, uy * 0.8 + Math.sin(q) * s * 0.4, Math.sin(q) * s, 0.09 + Math.random() * 0.06, 1 + Math.random() * 0.5, i % 3 ? '#f3ece0' : '#cdbf9f', { grow: 2.4, drag: 2.2 }); }
      L.play('puff', 0.7); L.play('crash', 0.12, 0.8); const km = a * RE; L.pop(`${km < 10 ? km.toFixed(1) : Math.round(km)} km`, new THREE.Vector3(ux * (RE + 0.3), uy * (RE + 0.3), 0)); if (trail) trail.color('#ffb09c');
      if (S.shots > 1 || L.stepId === 'more' || S.free) L.say(a < 0.35 ? 'Plop. That was close by. <b>Faster!</b>' : a < 1.3 ? 'Farther! But it still comes down. <b>Faster!</b>' : a < 2.6 ? 'Look how the ground curves away below it. <b>Faster!</b>' : '<b>Half round the world!</b> Just a little more…');
    };
    const step = (b, dt) => {
      const r = Math.hypot(b.x, b.y), pace = (13 + 32 * smooth(158, 308, b.v)) * (r / TOP) ** 1.5, n = Math.max(1, Math.ceil(dt * pace / 0.25)), h = dt * pace / n;
      for (let i = 0; i < n && b.on; i++) { fall(b, GM, h); const a = Math.atan2(b.x, b.y); let d = a - b.a0; if (d < -Math.PI) d += TAU; if (d > Math.PI) d -= TAU; b.a += d; b.a0 = a; if (i % 3 === 0 || i === n - 1) trail.add(b.x, b.y, 0, 0.05); const q = Math.hypot(b.x, b.y); if (q < RE + 0.01) return land(b); if (q > 80) { b.on = false; S.lost = true; L.play('miss', 0.4); L.say('Gone, and it never comes back! <b>A bit slower.</b>'); trail.color('#ffd35c'); return; } }
      S.far = Math.max(S.far, r); const up = b.y > RE * 0.6 && Math.abs(b.x) < 8; if (b.a > TAU * 0.86 && !S.duckT && up && S.orbit) { S.duckT = 1; L.shout('Duck!', '', 1); L.play('beep', 0.4, 1.4); }
      if (b.a > TAU - 0.02 && !b.round) { b.round = 1; S.laps++; L.play('hoop', 0.6); L.play('checkpoint', 0.5); trail.color('#9be88a'); trail.u.uFade.value = 30; }
    };
    L.script([
      { id: 'fire', view: top, sec: 0, say: 'A mountain so tall that its top is above the air. And a cannon. <b>Fire!</b>', until: () => S.landed > 0, hint: 'Press the yellow button, or the space bar.', after: 9 },
      { id: 'more', view: whole(36), sec: 2.4, enter: () => { L.show(speed); air.alpha = 0.5; }, say: 'It falls down, of course. But the Earth is <b>round</b>. What if you shoot faster?', until: () => S.laps > 0, update: () => { const h = clamp(S.far * 2 + 8, 36, 122); if (Math.abs(h - (S.h || 36)) > 2) { S.h = h; L.rig.go(whole(h), 1.2); } if (S.lost && S.ball && !S.ball.on && !S.back) { S.back = 1; S.lost = 0; L.wait(1.6).then(() => { S.back = 0; S.far = 0; }); } }, hint: 'Move the slider, then <b>Fire!</b> Go up in big steps.', after: 26 },
      { id: 'round', say: 'It flew once <b>round the whole Earth</b>, and still it is falling. Look closely!', ok: 'So why?', enter: () => { S.show = 1; L.rig.go(whole(clamp(S.far * 2.2 + 5, 36, 80)), 1.8); } },
    ]);
    const u = new THREE.Vector3();
    return {
      S, shoot, speed, free() { S.free = true; },
      // The mountain comes up out of the ground when the camera is nearly there.
      arrive() { L.play('rocket', 0.18, 0.5); L.tween(1.5, k => { const e = 1 - (1 - k) ** 3, w = Math.sin(k * 9) * (1 - k) * 0.05; S.up = k; hill.scale.set(0.35 + 0.65 * e, 1, 0.35 + 0.65 * e); hill.position.y = (-2.6 * (1 - e) + w) * SKY; if (Math.random() < 0.5 * (1 - k)) { const a = Math.random() * TAU; puffs.spawn(Math.cos(a) * 1.7 * SKY, RE - 0.15 * SKY, Math.sin(a) * 1.7 * SKY, Math.cos(a) * 0.5 * SKY, 0.35 * SKY, Math.sin(a) * 0.5 * SKY, 0.16 * SKY, 1.2, '#f3ece0', { grow: 2.2, drag: 1.6 }); } }).then(() => { S.up = 1; L.play('splash', 0.2, 0.7); }); L.rig.shake = 1.2; },
      update(dt, t) {
        hill.visible = S.up > 0; const b = S.ball; if (b?.on) step(b, dt); puffs.step(dt); S.kick = Math.max(0, (S.kick || 0) - dt * 2.4); if (S.duckT) S.duckT = Math.max(0, S.duckT - dt * 0.42); const dk = smooth(0, 0.25, S.duckT) * smooth(1, 0.86, S.duckT); C.g.position.x = -0.16 * SKY * S.kick; C.g.position.y = TOP + (0.02 - 0.34 * dk) * SKY; C.g.rotation.z = 0.1 * S.kick; C.g.scale.y = 1 - 0.35 * dk;
        ballM.visible = !!b && (b.on || S.landed > 0); if (b) { const size = Math.max(0.085 * SKY, L.rig.dist * 0.0078); ballM.scale.setScalar(size); if (b.on) ballM.position.set(b.x, b.y, 0); ballM.visible = b.on; }
        const show = S.show && b?.on; down.show(false); if (show) { const r = Math.hypot(b.x, b.y), v = Math.hypot(b.vx, b.vy), k = 8; down.set(u.set(b.x, b.y, 0), -b.x / r * 2, -b.y / r * 2); on.set([[b.x, b.y, 0], [b.x + b.vx / v * k * 0.5, b.y + b.vy / v * k * 0.5, 0], [b.x + b.vx / v * k, b.y + b.vy / v * k, 0]]); on.alpha = 0.9; L.tag('straight', 'straight on', () => u.set(b.x + b.vx / v * k, b.y + b.vy / v * k, 0), { side: 't' }).fit = true; L.tag('falls', 'but it falls', () => down.tip, { side: 'b', col: '#ff9d84' }).fit = true; } else if (on.alpha) { on.alpha = 0; L.untag('straight', 'falls'); }
      },
      dispose() { puffs.end(); },
    };
  },
};
