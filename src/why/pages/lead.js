// How do you hit a Moon that moves? A cannon so tall that its mouth is above the air shoots straight up at the Moon. The trip takes 4 minutes, and meanwhile the
// Moon runs 4 marks along its path: a mark a minute. So the first shot, straight at the Moon, finds nobody at home. Then the child puts the target where the
// Moon will be, and at last once more with a pinch more powder, when the trip takes only 2 minutes. Frame: orbit (km, middle of the Earth).
// True: the Earth holds the rocket back all the way up, so that it comes to the Moon's path slowly, and the Moon bends its way when it comes near.
// Simpler than true: the Moon's path is a circle, its pull counts from 14 km on, the Earth does not turn under the cannon, the Moon is drawn twice too big, and
// four minutes pass in six seconds. (Mission 11 starts from a low orbit and flies a bent way of 9 minutes; the thought is the same.)
import * as THREE from 'three';
import { lathe, matte, mesh } from '../../garage/things.js';
import { cannon, metals, toyRocket } from '../props.js';
import { Cotton } from '../../view/cotton.js';
import { Trail, circle, fall } from '../lines.js';
import { besideCard, plain, plate, touch, toyMoon } from './_space.js';
import { G0, R, clamp, smooth } from '../../sim/planet.js';
import { RM } from '../../sim/moon.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, GM = G0 * R * R, GL = 1.62 * RM * RM, RE = R / 1000, RO = 50, RD = 3.2, LAP = TAU * Math.sqrt((RO * 1000) ** 3 / GM), W = TAU / LAP, MARK = W * 60, FIRST = -2, LAST = 9, MOUTH = RE + 5.9, GUN = 1.28, SLOW = 240, FAST = 120, YELLOW = '#ffd35c';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, on = (a, r = RO) => [Math.sin(a) * r, Math.cos(a) * r];
// The speed at the cannon's mouth with which it takes T seconds to the Moon's path (straight up, from the height at which it would turn round).
const speedFor = T => { const trip = top => { const f = r => { const x = r / top; return Math.acos(Math.sqrt(x)) + Math.sqrt(x * (1 - x)); }; return Math.sqrt(top ** 3 * 1e9 / (2 * GM)) * (f(MOUTH) - f(RO)); }; let a = RO, b = 2000; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (trip(m) > T) a = m; else b = m; } return Math.sqrt(2 * GM * (1 / MOUTH - 1 / b) / 1000); };

export default {
  frame: 'orbit', hour: 15.4, title: 'How do you hit a Moon that moves?', limit: [40, 16, 34],
  view: { at: [2, 23, 0], w: 95, h: 56, az: 0, el: 46, fov: 24 },
  take: 'Aim where the Moon <b>will be when you arrive</b>. It is like a pass in football: kick it to where the runner is going.',
  build(L) {
    const tall = () => innerWidth < innerHeight, S = { a0: tall() ? 4 * RAD : -48 * RAD, aim: 0, th: 0, t: 0, T: SLOW, phase: 'aim', shots: 0, hits: 0, told: 0, lean: 0, kick: 0, drag: false, spin: 0, best: 1e9 }, SPEED = { [SLOW]: speedFor(SLOW), [FAST]: speedFor(FAST) }, p1 = V(), p2 = V(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), C = new THREE.Color();
    const target = () => S.a0 + S.aim * MARK, moonAt = () => S.a0 + S.t * W;

    // ---------- The cannon: it rolls round the Earth to the place under its target ----------
    const { gold, iron } = metals(), wood = matte('#a8683a'), dark = matte('#6d4227'), red = matte('#d93a2b'), gun = L.add(new THREE.Group()), tube = cannon({ wheels: false }), wheels = []; tube.scale.setScalar(4.8); tube.rotation.z = Math.PI / 2; tube.position.y = 2.05; gun.add(tube);
    mesh(new THREE.BoxGeometry(3.7, 0.5, 1.7), wood, gun).position.y = 0.72; for (const z of [-0.92, 0.92]) { const s = new THREE.Shape([[-1.15, 0], [1.15, 0], [0.42, 1.55], [-0.42, 1.55]].map(p => new THREE.Vector2(...p))); mesh(new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, -0.12), red, gun).position.set(0, 0.9, z); mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 18).rotateX(Math.PI / 2), gold, gun).position.set(0, 2.05, z * 1.24); }
    for (const x of [-1.25, 1.25]) for (const z of [-1.12, 1.12]) { const w = new THREE.Group(); w.position.set(x, 0.62, z); gun.add(w); wheels.push(w); mesh(new THREE.TorusGeometry(0.54, 0.13, 10, 28), dark, w); mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 16).rotateX(Math.PI / 2), gold, w); for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(0.12, 1.02, 0.1).rotateZ(i / 3 * Math.PI), wood, w, false); }
    const ship = L.add(toyRocket({})), body = { x: 0, y: 0, vx: 0, vy: 0 }, stuck = [];

    // ---------- The Moon, its path with a mark for every minute, the target ----------
    const moon = L.add(new THREE.Group()), ball = toyMoon(RD); moon.add(ball); const path = L.fx.add(new Trail(L.fx, { color: '#dfe8f6', w: 50, px: 1, alpha: 0.4, dash: 1.1 })), went = L.fx.add(new Trail(L.fx, { color: YELLOW, w: 90, px: 1.8, max: 120, alpha: 0.95 })); path.set(circle(RO, 300));
    const N = LAST - FIRST + 1, ticks = L.add(new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 1, 0.34), new THREE.MeshBasicMaterial({ color: '#ffffff' }), N)); ticks.frustumCulled = false; const plates = [2, 4, 6, 8].map(n => { const o = L.add(plate(String(n))); o.userData.n = n; o.userData.k = 0; return o; });
    const dots = L.add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 14, 10), new THREE.MeshBasicMaterial({ color: YELLOW }), 30)); dots.count = 0; dots.frustumCulled = false;
    const line = L.fx.add(new Trail(L.fx, { color: '#ffffff', w: 90, px: 1.4, alpha: 0.75, dash: 1.8, flow: 5, max: 4 })), rim = L.fx.add(new Trail(L.fx, { color: YELLOW, w: 150, px: 2, dash: RD * 1.12 * TAU / 16, flow: 1.4, max: 80 })), fill = L.add(mesh(new THREE.CircleGeometry(RD * 1.1, 40), new THREE.MeshBasicMaterial({ color: YELLOW, transparent: true, opacity: 0.16, depthWrite: false }), null, false));
    let trail = L.fx.add(new Trail(L.fx, { color: '#ffffff', w: 130, px: 2, max: 900, alpha: 0 })); const old = [], puffs = new Cotton(L.set, 90, { plain: true });
    const setTicks = () => { for (let i = 0; i < N; i++) { const n = i + FIRST, a = S.a0 + n * MARK, even = n % 2 === 0, [x, y] = on(a), lit = S.t / 60 >= n - 0.02 && n >= 0 && S.t > 0, k = n <= S.seen && !(S.phase === 'hit' && n > S.t / 60 + 2.2) ? 1 : 0.001, s = S.px; Q.setFromAxisAngle(p2.set(0, 0, 1), -a); ticks.setMatrixAt(i, M4.compose(p1.set(x, y, 0), Q, p2.set(s * k, (even ? 3 : 1.5) * s * k, s * k))); ticks.setColorAt(i, C.set(lit ? YELLOW : even ? '#ffffff' : '#b9c6dc')); } ticks.instanceMatrix.needsUpdate = true; ticks.instanceColor.needsUpdate = true; };
    S.seen = -9; S.px = 1;

    // ---------- Aim and fire ----------
    const fire = L.button('right', { label: 'Fire!', key: 'Space', kind: 'gold big', hold: true, onDown: () => (S.phase === 'hit' ? replay() : shoot()) }), powder = L.choice('left', { label: 'The trip takes', options: [{ id: SLOW, label: '4 min' }, { id: FAST, label: '2 min' }], value: SLOW, onChange: v => { S.T = +v; } }); L.show(powder, false);
    const grab = show => { if (!show) { L.untag('grab'); return; } let o = null; L.grip('grab', () => { const [x, y] = on(target()); return p2.set(x, y, 0); }, { start() { S.drag = true; o = null; }, move(dx, dy, e) { const [x, y] = on(target()), s = L.G.screen(p1.set(x, y, 0)); o ||= [e.clientX - dx - s.x, e.clientY - dy - s.y]; let best = 1e9, to = S.aim; for (let n = FIRST; n <= LAST; n += 0.1) { const [u, v] = on(S.a0 + n * MARK), q = L.G.screen(p1.set(u, v, 0)), d = Math.hypot(q.x - e.clientX + o[0], q.y - e.clientY + o[1]); if (d < best) { best = d; to = n; } } aimAt(to); }, end() { S.drag = false; } }, 'o'); };
    const cry = (text, kind, sec) => { L.shoutEl.style.scale = innerHeight < 520 ? '0.66' : ''; L.shoutEl.style.left = kind === 'good' && !tall() ? '77%' : ''; L.shoutEl.style.top = tall() ? '64%' : kind === 'good' ? '60%' : '44%'; L.shout(text, kind, sec); };   // big words stand where nothing happens
    const aimAt = n => { n = clamp(n, FIRST, LAST); if (Math.round(n) !== Math.round(S.aim)) L.play('tick', 0.3, 1 + n * 0.03); S.aim = n; S.moved = true; };
    function shoot() {
      if (S.phase !== 'aim' || L.G.leaving || !fire.enabled) return; const a = S.th = target(), v = SPEED[S.T], [x, y] = on(a, MOUTH); gun.rotation.z = -a; Object.assign(body, { x, y, vx: Math.sin(a) * v, vy: Math.cos(a) * v }); Object.assign(S, { phase: 'fly', t: 0, min: 0, best: 1e9, there: false, told: 0, kick: 1, turn: 0, miss: '' }); S.shots++; L.hinted = true; if (L.stepId !== 'answer') L.say(S.canAim ? 'Will the Moon be there <b>in time</b>?' : 'Perfect aim. What could <b>possibly</b> go wrong?'); grab(false); fire.enable(false); L.untag('goal');
      trail = L.fx.add(new Trail(L.fx, { color: '#ffffff', w: 130, px: 2.2, max: 900 })); trail.add(x, y, 0); L.play('whoomph', 0.75, 0.8); L.play('crash', 0.2, 0.7); L.rig.shake = 8; for (let i = 0; i < 22; i++) { const q = Math.random() * TAU, s = 0.6 + Math.random() * 3.2, u = Math.random() * 4.5; puffs.spawn(x, y, 0, Math.sin(a) * u + Math.cos(q) * s * Math.cos(a), Math.cos(a) * u - Math.cos(q) * s * Math.sin(a), Math.sin(q) * s, 0.35 + Math.random() * 0.45, 1.1 + Math.random() * 0.9, i % 4 ? '#ffffff' : '#ffe0a8', { grow: 2.6, drag: 2.4 }); }
    }
    // Everything back to the start: the Moon runs backwards along its path.
    function rewind(sec = 0.9) {
      if (S.phase === 'back' || S.phase === 'aim') return Promise.resolve(); const t0 = S.t, hit = S.phase === 'hit'; S.phase = 'back'; trail.color('#cfd9ea'); trail.u.uDash.value = 0.9; trail.alpha = 0.26; old.push(trail); if (old.length > 3) L.fx.remove(old.shift()); if (hit) ship.visible = false; L.play('servo', 0.35, 1.5); const s0 = ship.scale.x;
      return L.tween(sec, k => { S.t = t0 * (1 - smooth(0, 1, k)); if (!hit) ship.scale.setScalar(Math.max(0.001, s0 * (1 - k * 1.6))); }).then(() => { S.t = 0; S.phase = 'aim'; S.lean = 0; dots.count = 0; ship.visible = true; S.load = 0; L.play('pop', 0.5, 0.9); fire.enable(true); if (S.canAim) grab(true); if (S.missed > 1 && L.stepId !== 'answer') L.wait(1.2).then(() => { if (S.phase === 'aim' && S.missed > 1) L.say(tip()); }); });
    }
    const tip = () => `The Moon runs <b>one mark a minute</b>. Your trip takes ${S.T === FAST ? 'two' : 'four'}.`;
    const replay = () => { if (S.phase === 'hit' && S.free && !L.G.leaving) { L.rig.go(cam, 1.3); fire.enable(false); rewind().then(() => fire.label('Fire!')); } };
    function verdict(late) {   // it missed: how much too late or too early
      const n = Math.round(Math.abs(S.gap)), m = n < 1 ? 'less than a minute' : n === 1 ? '1 minute' : `${n} minutes`; S.phase = 'gone'; S.told = 0.01; if (S.canAim) S.missed = (S.missed || 0) + 1; S.miss = late ? 'late' : 'early'; trail.color('#ffb09c'); L.play('miss', 0.5);
      if (!S.canAim || (S.aim < 0.5 && S.aim > -0.5)) { cry('Nobody home!', 'bad', 1.8); L.say(S.canAim ? 'It will not wait for you! Drag the target <b>ahead</b> of the Moon.' : 'The Moon <b>did not wait</b>.'); }
      else if (S.aim < 0) { cry('Wrong way!', 'bad', 1.5); L.say('The Moon flies <b>the other way</b>!'); }
      else { cry(n < 2 ? 'So close!' : late ? 'Too late!' : 'Too early!', 'bad', 1.5); L.say(late ? `The Moon went by <b>${m} ago</b>. Aim further ahead!` : `The Moon gets here <b>in ${m}</b>. Aim less far ahead!`); }
    }
    function strike() {   // the Moon and the rocket meet
      const a = moonAt(), [mx, my] = on(a); S.phase = 'hit'; S.hits++; S.missed = 0; S.told = 0.01; trail.color('#9be88a'); p1.set(body.x - mx, body.y - my, 0).normalize(); S.side = p1.clone(); S.tip = RD + 2.8 * ship.scale.x; moon.updateMatrixWorld(); const u = p1.clone().applyQuaternion(Q.copy(moon.quaternion).invert()), g = toyRocket({}); plain(g); g.userData.flame.set(0, 0, 0); const s = ship.scale.x, hold = new THREE.Group(); hold.position.copy(u).multiplyScalar(RD * 0.985); hold.quaternion.setFromUnitVectors(V(0, -1, 0), u); g.scale.setScalar(s); g.position.y = -1.5 * s; hold.add(g, plain(mesh(lathe([[1.5, -0.04], [1.05, 0.12], [0.78, 0.34], [0.5, 0.28], [0.4, -0.1]].map(q => [q[0] * s, q[1] * s]), 18).rotateX(Math.PI), matte('#cbc5bb'), null, false))); moon.add(hold); stuck.push({ hold, g, t: 0, q: hold.quaternion.clone(), ax: V(u.y, -u.x, u.z * 0.3).normalize() }); if (stuck.length > 6) stuck.shift().hold.removeFromParent(); ship.visible = false;
      for (let i = 0; i < 26; i++) { const q = Math.random() * TAU, s2 = 1.4 + Math.random() * 3, w = p2.set(Math.cos(q) * p1.y, -Math.cos(q) * p1.x, Math.sin(q)); puffs.spawn(mx + p1.x * RD, my + p1.y * RD, 0, w.x * s2 + p1.x * 1.6, w.y * s2 + p1.y * 1.6, w.z * s2, 0.16 + Math.random() * 0.26, 0.9 + Math.random() * 1.1, i % 3 ? '#efe8da' : '#c9c3b8', { grow: 1.8, drag: 1.8 }); }
      S.pulse = 1; L.play('crash', 0.35, 1.3); L.play('whoomph', 0.45, 1.5); L.play('stamp', 0.7, 0.9); L.wait(0.25).then(() => L.play('checkpoint', 0.6)); cry('Bullseye!', 'good', 1.7); if (L.stepId !== 'answer') L.say('Yes! <b>Right on time.</b>'); L.rig.shake = 5; near(a);
    }
    // The picture after a hit: the Moon with the rocket in it, and behind it the Earth, where it came from. On an upright phone they stand one above the other.
    // Wherever on its path the Moon was hit, both of them and the rocket fill the free part of the screen together, also when a larger card comes up.
    const framed = a => {
      const r = V(Math.sin(a), Math.cos(a), 0), t = V(Math.cos(a), -Math.sin(a), 0), q = (tall() ? r.clone().multiplyScalar(0.94).addScaledVector(t, -0.34).add(V(0, 0, 0.12)) : r.clone().multiplyScalar(0.92).addScaledVector(t, -0.2).add(V(0, 0, 0.36))).normalize(), az = Math.atan2(q.x, q.z), X = V(Math.cos(az), 0, -Math.sin(az)), Y = V().crossVectors(q, X), [x, y] = on(a + 0.012), M = V(x, y, 0), at = M.clone(), v = { at: [0, 0, 0], w: 15, h: 13, az: az / RAD, el: Math.asin(q.y) / RAD, fov: 50 };
      for (let i = 0; i < 12; i++) {   // each thing: how far to the right, how high, how deep, how large; then where its edges are in the picture (the camera stands
        // a little aside of what it looks at, where cards cover one side: off)
        const z = L.rig.solve(v), d = z.d, off = [-z.x * 2 * Math.tan(v.fov * RAD / 2) * d * L.rig.aspect, -z.y * 2 * Math.tan(v.fov * RAD / 2) * d], m = M.clone().sub(at), tip = m.clone().addScaledVector(S.side, S.tip), all = [[m.dot(X), m.dot(Y), d, RD], [tip.dot(X), tip.dot(Y), d - tip.dot(q), 0.4], [-at.dot(X), -at.dot(Y), d + at.dot(q), RE * 1.08]], edge = (k, side) => { const e = all.map(c => { const u = c[k] - off[k]; return d * Math.tan(Math.atan2(u, c[2]) + side * Math.asin(Math.min(0.9, c[3] / Math.hypot(u, c[2])))) + off[k]; }); return side < 0 ? Math.min(...e) : Math.max(...e); }, x0 = edge(0, -1), x1 = edge(0, 1), y0 = edge(1, -1), y1 = edge(1, 1);
        at.addScaledVector(X, (x0 + x1) / 2).addScaledVector(Y, (y0 + y1) / 2); v.w = (x1 - x0) * (tall() ? 1.18 : 1.1); v.h = (y1 - y0) * 1.12;
      }
      return { ...v, at: at.toArray() };
    };
    const near = a => { S.hitAt = a; S.view = framed(a); L.rig.go(S.view, 1.5); }, room = () => L.rig.free.reduce((q, x) => q * 3 + x, L.rig.aspect);

    const base = () => S.try || (tall() ? { at: [27.4, 13, 0], w: 65, h: 92, az: 34, el: 8 } : innerHeight < 520 ? { at: [2, 22, 0], w: 95, h: 46, az: 0, el: 58 } : { at: [2, 23, 0], w: 95, h: 56, az: 0, el: 46 }), B = base(), cam = { at: [...B.at], w: B.w, h: B.h, az: B.az, el: B.el, fov: 24 };
    L.script([
      { id: 'first', say: 'A cannon as tall as the sky, and it points <b>straight at the Moon</b>. Fire!', until: () => S.told > 2.6, hint: `Press the yellow button${touch ? '' : ', or the space bar'}.`, after: 9 },
      { id: 'ahead', say: 'The trip takes <b>4 minutes</b>. Drag the target to where the Moon will be then!', enter: () => { S.canAim = true; S.seen = LAST; rewind(); }, update: () => { const k = L.st - 2.6; if (!S.moved && S.phase === 'aim' && k > 0 && k < 1.8) S.aim = 0.9 * Math.sin(k / 1.8 * Math.PI) ** 2; else if (!S.moved && k >= 1.8 && k < 2) S.aim = 0; }, until: () => S.hits > 0 && S.told > 2.4, hint: () => (S.moved ? tip() : `Pull the yellow ring along the path${touch ? '' : ', or press the arrow keys'}. Then fire!`), after: 14 },
      { id: 'bull', say: 'You and the Moon came to the <b>same place at the same moment</b>.', ok: 'And now faster!' },
      { id: 'fast', say: 'A pinch more gunpowder: now the trip takes only <b>2 minutes</b>. Where do you aim?', enter: () => { S.T = FAST; powder.set?.(FAST); L.rig.go(cam, 1.5); rewind(1.1); }, until: () => S.hits > 1 && S.told > 2.6, hint: tip, after: 16 },
    ]);
    plain(L.set); ship.userData.flame.over?.(true); ship.userData.flame.set(0, 0, 0); L.rig.go(cam, 0); S.gunAt = S.a0 + 2.1; let last = '';
    return {
      S, shoot, aimAt, rewind, cam, gun, moon,
      arrive() { L.play('servo', 0.4, 0.8); S.drive = true; },
      free() { S.free = true; L.show(powder, true); },
      update(dt, t, real) {
        // Keys
        if (S.phase === 'aim' && S.canAim) { const k = L.ks, d = (k.has('ArrowRight') || k.has('KeyD') || k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') || k.has('ArrowDown') ? 1 : 0); if (d) { S.run = Math.min(4.5, (S.run || 1.2) + real * 4.5); aimAt(S.aim + d * S.run * real); } else S.run = 1.2; }
        // The flight
        if (S.phase === 'fly' || S.phase === 'gone') {
          const a = moonAt(), [mx, my] = on(a), d = Math.hypot(body.x - mx, body.y - my), quiet = S.phase === 'gone' ? mix(0.12, 0.7, smooth(0.9, 2.4, S.told)) : mix(0.34, 1, smooth(4.5, 15, d)), rate = (S.T === FAST ? 31 : 44) * quiet, n = Math.max(1, Math.ceil(dt * rate / 0.5)), h = dt * rate / n;
          for (let i = 0; i < n && (S.phase === 'fly' || S.phase === 'gone'); i++) {
            S.t += h; const [qx, qy] = on(moonAt()), ux = qx - body.x, uy = qy - body.y, l = Math.hypot(ux, uy), k = smooth(14, 9, l) * GL / (l * l * 1e6) / l; fall(body, GM, h, ux * k, uy * k); const r = Math.hypot(body.x, body.y);
            if (S.t >= (S.min + 1) * 60 && S.phase === 'fly' && S.min < 29) { S.min++; dots.setMatrixAt(S.min - 1, M4.makeScale(S.px, S.px, S.px).setPosition(body.x, body.y, 0)); dots.count = S.min; dots.instanceMatrix.needsUpdate = true; S.seen = Math.max(S.seen, S.min); L.play('tick', 0.3, S.min % 2 ? 1.3 : 1.9); }
            if (S.phase !== 'fly') continue; S.best = Math.min(S.best, l); if (l < RD + 0.25) { strike(); break; }
            if (!S.there && (r > RO - 0.15 || (S.t > 60 && body.x * body.vx + body.y * body.vy < 0))) { S.there = true; S.gap = (moonAt() - S.th) / MARK; }
            if (S.there) { const back = r < RO - 1.6 && body.x * body.vx + body.y * body.vy < 0, off = Math.abs(moonAt() - S.th) / RAD; if ((l > S.best + 0.35 && (S.gap > 0 || off < 25)) || (back && S.gap < 0 && off > 9)) verdict(S.gap > 0); }
          }
          if (S.phase === 'fly' || S.phase === 'gone') { trail.add(body.x, body.y, 0, 0.12); if (Math.hypot(body.x, body.y) < MOUTH) body.vx = body.vy = 0; }
        }
        if (S.told) S.told += real; if (S.phase === 'gone' && S.canAim && S.told > 2.7) rewind(); if (S.phase === 'hit' && S.free && S.told > 1.9 && !fire.enabled) { fire.label('Once more'); fire.enable(true); }
        // The cannon
        const to = S.phase === 'aim' ? target() : S.th; if (S.drive) { const g0 = S.gunAt; S.gunAt += (to - S.gunAt) * (1 - Math.exp(-real * 5.5)); S.spin += (S.gunAt - g0) * RE / 0.62 / GUN; S.roll = Math.abs(S.gunAt - g0) / Math.max(real, 1e-3); } L.loop('servo', S.drive ? clamp((S.roll || 0) * 0.5 - 0.02, 0, 0.3) : 0, 0.8 + clamp((S.roll || 0) * 0.3, 0, 0.7), 0.08); const gy = on(S.gunAt, RE); gun.position.set(gy[0], gy[1], 0); gun.rotation.z = -S.gunAt; for (const w of wheels) w.rotation.z = -S.spin; S.kick = Math.max(0, S.kick - real * 2.2); tube.position.y = 2.05 - 0.8 * S.kick * S.kick; gun.scale.set(GUN * (1 + 0.08 * S.kick), GUN * (1 - 0.1 * S.kick), GUN);
        // The rocket: in the barrel, on its way, or looking for the Moon
        S.px = clamp(L.rig.dist / 104, 0.45, 1.5); const big = Math.max(0.95, S.px), F = ship.userData.fins; if (S.phase === 'aim') { S.load = Math.min(1, (S.load ?? 1) + real * 3); const r = MOUTH - 0.75 + 0.35 * Math.sin(S.load * Math.PI) - 2 * (1 - S.load), [x, y] = on(S.gunAt, r); ship.position.set(x, y, 0); ship.rotation.z = -S.gunAt; ship.scale.setScalar(0.95); F.visible = false; } else if (S.phase === 'fly' || S.phase === 'gone') { const b = Math.atan2(body.x, body.y), far = Math.hypot(body.x, body.y), [mx, my] = on(moonAt()), d = Math.hypot(body.x - mx, body.y - my); F.visible = far > MOUTH + 1.6; ship.position.set(body.x, body.y, 0); let want = -b; if (S.phase === 'fly' && d < 11) { let q = Math.atan2(-(mx - body.x), my - body.y) - want; q -= Math.round(q / TAU) * TAU; want += q * smooth(11, 4.5, d); } S.turn += (want - (S.turn || want)) * (S.turn ? 1 - Math.exp(-real * 9) : 1); ship.rotation.z = (S.phase === 'fly' && d < 11 ? S.turn : (S.turn = want)) + (S.phase === 'gone' ? 0.42 * Math.sin(S.told * 5.2) * smooth(0.1, 0.4, S.told) * smooth(2.5, 1.5, S.told) : 0); ship.scale.setScalar(mix(0.95, big, smooth(MOUTH, MOUTH + 6, far))); }
        for (const s of stuck) if (s.t < 2.5) { s.t += real; s.hold.quaternion.copy(s.q).multiply(Q.setFromAxisAngle(V(0, 0, 1), 0.5 * Math.exp(-s.t * 2.6) * Math.sin(s.t * 24))); }
        // The Moon always shows the Earth the same face
        const a = moonAt(), [mx, my] = on(a); moon.position.set(mx, my, 0); M4.makeBasis(V(-Math.sin(a), -Math.cos(a), 0), V(0, 0, -1), V(Math.cos(a), -Math.sin(a), 0)); moon.quaternion.setFromRotationMatrix(M4); S.pulse = Math.max(0, (S.pulse || 0) - real * 1.6); ball.scale.setScalar(1 + 0.07 * S.pulse * Math.sin(S.pulse * 14)); if (S.phase === 'hit') S.t += dt * 12 * smooth(2.4, 0, S.told);
        if (S.t > 1) { const n = Math.max(2, Math.min(118, Math.ceil(S.t * W / 0.012))); went.set(Array.from({ length: n + 1 }, (_, i) => on(S.a0 + S.t * W * i / n))); went.alpha = 0.95; } else went.alpha = 0; setTicks();
        for (const o of plates) { const u = o.userData, show = S.seen >= u.n && S.phase !== 'hit' ? 1 : 0; u.k += (show - u.k) * (1 - Math.exp(-real * 9)); const [x, y] = on(S.a0 + u.n * MARK, RO + 5.2 * Math.max(0.8, S.px)); o.visible = u.k > 0.02; o.position.set(x, y, 0); o.scale.setScalar(Math.max(0.01, 1.9 * Math.max(0.8, S.px) * u.k * (1 + 0.6 * Math.sin(Math.min(1, u.k) * Math.PI)))); o.quaternion.copy(eye()); }
        // The target
        const aim = S.phase === 'aim' ? S.gunAt : S.th, shown = S.phase === 'aim' || S.phase === 'fly' || (S.phase === 'gone' && S.told < 3), T = S.phase === 'aim' ? target() : S.th, [gx, gy2] = on(T), q = eye(), r = RD * 1.12; rim.alpha = shown ? 1 : 0; fill.visible = shown; if (shown) { rim.set(Array.from({ length: 65 }, (_, i) => { const b = i / 64 * TAU; p1.set(Math.cos(b) * r, Math.sin(b) * r, 0).applyQuaternion(q); return [gx + p1.x, gy2 + p1.y, p1.z]; })); fill.position.set(gx, gy2, 0); fill.quaternion.copy(q); }
        line.alpha = S.phase === 'aim' ? 0.75 : 0; if (S.phase === 'aim') line.set([on(aim, MOUTH + 1.4), on(aim, RO - r)]);
        if (S.phase === 'aim' && S.canAim) { const n = Math.round(S.aim), m = Math.abs(n); L.tag('goal', n === 0 ? 'now<small>the Moon is here</small>' : n > 0 ? `in ${n} min<small>the Moon is here</small>` : `${m} min ago<small>the Moon was here</small>`, () => { const [x, y] = on(target(), RO - (tall() ? 9.5 : 8.5)); return p2.set(x, y, 0); }, { side: 'b', col: YELLOW, gap: 0 }).e.lastChild.style.display = 'none'; }
        // The camera leans toward the two of them when they come close to each other
        const lean = S.phase === 'fly' && S.t > S.T * 0.5 ? 0.75 * smooth(17, 6, Math.hypot(body.x - mx, body.y - my)) : S.phase === 'gone' ? (tall() ? 0.12 : 0.24) * smooth(2.7, 1.8, S.told) : 0; S.lean += (lean - S.lean) * (1 - Math.exp(-real * 2.6)); const b = base(), k = S.lean; if (tall() !== S.up && S.phase === 'aim') { S.up = tall(); S.a0 = S.up ? 4 * RAD : -48 * RAD; } const fx = S.phase === 'gone' ? body.x : (body.x + mx) / 2, fy = S.phase === 'gone' ? Math.min(RO, body.y) + (tall() ? 0 : 9) : (body.y + my) / 2; cam.at[0] = mix(b.at[0], S.fx = k > 0.01 ? fx : b.at[0], k); cam.at[1] = mix(b.at[1], k > 0.01 ? fy : b.at[1], k); cam.w = mix(b.w, 26, k); cam.h = mix(b.h, 18, k); cam.az = b.az; cam.el = b.el;
        const s = S.phase === 'fly' || S.phase === 'gone' || S.phase === 'hit' ? `${Math.min(99, Math.round((S.phase === 'fly' ? S.t : S.at ??= S.t) / 60 + 0.3))} min <small>on the way</small>` : ''; if (S.phase === 'fly' || S.phase === 'aim') S.at = undefined; if (s !== last) { last = s; L.score(s || null); } besideCard(L);
        if (S.phase === 'hit' && L.rig.view === S.view) { const q = room(), v = S.view; if (q !== S.room) { S.room = q; S.want = framed(S.hitAt); } const k = 1 - Math.exp(-real * 5), to = S.want; for (let i = 0; i < 3; i++) v.at[i] += (to.at[i] - v.at[i]) * k; v.w += (to.w - v.w) * k; v.h += (to.h - v.h) * k; }
        puffs.step(dt);
      },
      dispose() { puffs.end(); for (const p of plates) p.userData.end(); },
    };
    // Which way the camera stands, in the page's frame.
    function eye() { return (S.eye ||= new THREE.Quaternion()).copy(L.G.camera.quaternion).premultiply((S.un ||= new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(L.G.M)).invert())); }
  },
};
