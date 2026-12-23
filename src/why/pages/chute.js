// Why no parachute on the Moon? A crate with a parachute and a hammer hang ten metres up, on the Moon. Let go, they land together. Then a clear tent is
// blown up round them, and in the air inside the same cloth opens. The cloth is real cloth (../canopy.js). Frame: moon (metres).
import * as THREE from 'three';
import { Grains } from '../../garage/air.js';
import { Canopy } from '../canopy.js';
import { gantry, Hook, hammer, box, Tent } from '../props.js';
import { clamp, smooth } from '../../sim/planet.js';

const G = 1.62, H = 9.6, X = 2.3, TOP = 17.6, SIZE = 1.15, EYE = SIZE + 0.2, HANG = H + EYE + 2.6 + 2.42, VT = 1.75, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), kmh = v => Math.round(v * 3.6) + ' km/h';

export default {
  frame: 'moon', title: 'Why no parachute on the Moon?', limit: [34, 9, 30],
  view: { at: [0, 8.4, 0], w: 13, h: 18.6, az: -14, el: 5, fov: 36 },
  take: 'A parachute has to <b>catch air</b>, and the Moon has none. Up there only your <b>engine</b> can slow you down.',
  build(L) {
    const S = { on: false, a: H, va: 0, b: H, vb: 0, hitA: 0, hitB: 0, t: 0, runs: 0, air: 0, lift: 0, end: 0, bounce: 0 }, tall = () => innerWidth < innerHeight, base = L.add(new THREE.Group()); base.add(gantry(TOP));
    const tent = new Tent(base), hooks = [-X, X].map(x => new Hook(base, x, TOP - 0.1)), crate = box(SIZE), ham = hammer(); crate.position.set(-X, H, 0); ham.position.set(X, H, 0); base.add(crate, ham); const cloth = new Canopy(base); cloth.box = { x: -X, y: H, w: SIZE / 2, h: SIZE + 0.1 }; const eye = V(-X, H + EYE, 0), hook = V(-X, HANG, 0); cloth.hang(hook, eye);
    const dust = L.fx.add(new Grains(L.fx, { max: 1100, stretch: 0.03, px: 1.2, order: 3, shine: 0.1 })), bits = [], motes = L.fx.add(new Grains(L.fx, { max: 520, stretch: 0.05, px: 1.25, order: 4, shine: 0.35, soft: 0.5 })), M = Array.from({ length: tall() ? 330 : 500 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, f: Math.random() * 9, on: false }));
    const go = L.button('right', { label: 'Let go!', key: 'Space', kind: 'gold big', hold: true, onDown: () => drop() }), tap = L.button('left', { label: 'Let the air out', key: 'KeyA', onClick: () => fill(!tent.goal) }); L.show(go, false); L.show(tap, false);
    const hang = () => ({ ...L.def.view, w: tall() ? 9.6 : 13 }), low = { at: [0, 7.6, 0], w: 12, h: 16.8, az: -18, el: 6, fov: 36 }, follow = () => { low.at[1] = 3.6 + 0.42 * S.a; low.h = 9.6 + 0.75 * S.a; low.w = tall() ? 9 : 12; };
    // Up on the hooks again: the ropes come down and carry both back to their places.
    function hoist(sec = 1.9) { S.on = false; S.up = { t: 0, sec, a: S.a, b: S.b }; cloth.hook = V(cloth.p[0], cloth.p[1], cloth.p[2]); S.from = cloth.hook.clone(); S.end = 0; L.untag('ka', 'kb', 'side'); L.loop('servo', 0.22, 0.9); }
    function ready() { S.up = null; S.a = S.b = H; S.va = S.vb = S.hitA = S.hitB = S.t = 0; cloth.hook.copy(hook); L.loop('servo', 0, 1); L.play('tick', 0.4, 0.7); }
    function drop() { if (S.on || S.up || S.lock || L.G.leaving) return; S.on = true; S.t = 0; S.runs++; S.va = S.vb = S.hitA = S.hitB = 0; S.end = 0; cloth.release(); L.play('click', 0.5, 0.7); L.play('decouple', 0.35); follow(); L.rig.go(low, 1); S.free && L.show(go, false); }
    function fill(on) { tent.goal = on ? 1 : 0; if (tap.label) tap.label(on ? 'Let the air out' : 'Blow it up'); L.play(on ? 'whoomph' : 'puff', 0.5, 0.7); L.loop('wind', on ? 0.4 : 0.25, on ? 1.2 : 0.8); L.wait(1.9).then(() => L.loop('wind', on ? 0.06 : 0, 0.7)); }
    // Dust from a landing. Without air every grain flies its own clean arc; in air it stops at once and hangs there.
    function thud(x, v) { const n = Math.min(260, 44 * v); for (let i = 0; i < n && bits.length < 1090; i++) { const a = Math.random() * 6.283, e = 0.25 + Math.random() * 0.8, u = v * (0.2 + 0.42 * Math.random()), r = 0.45 + Math.random() * 0.25; bits.push({ x: x + Math.cos(a) * r, y: 0.05, z: Math.sin(a) * r, vx: Math.cos(a) * Math.cos(e) * u, vy: Math.sin(e) * u, vz: Math.sin(a) * Math.cos(e) * u, t: 0, l: S.air > 0.5 ? 0.9 + Math.random() * 0.7 : 9, r: 0.014 + 0.05 * Math.random() ** 2.2, c: 0.72 + Math.random() * 0.25, air: S.air > 0.5 }); } }
    L.script([
      { id: 'bet', view: hang(), sec: 0, enter: () => { S.lock = true; L.point('A crate with a <b>parachute</b> and a <b>hammer</b>, 10 metres up. Which one will land first? <b>Put your flag on it!</b>', [{ id: 'crate', label: 'The crate', at: () => V(-X, S.a + SIZE / 2, SIZE / 2), side: 'b' }, { id: 'both', label: 'Both together', at: () => V(0, 0.4, 0), side: 't' }, { id: 'hammer', label: 'The hammer', at: () => V(X, S.b + 0.9, 0.3), side: 'b' }]).then(id => { S.bet = id; }); }, until: () => !!S.bet },
      { id: 'moon', say: 'This is the Moon: no air at all. <b>Let go!</b>', enter: () => { S.lock = false; L.show(go); }, until: () => S.end > 1.3, hint: 'Press the yellow button, or the space bar.', after: 9 },
      { id: 'same', say: () => (S.bet === 'both' ? '<b>You knew it:</b> together! ' : '<b>Surprise: both together!</b> ') + 'With no air, nothing fills the cloth. It falls like a stone.', enter: () => { S.lock = true; L.show(go, false); L.judge('both'); }, ok: 'Now with air!' },
      { id: 'tent', say: 'A tent as high as a house, blown up with <b>air</b>.', enter: () => { L.rig.go({ ...hang(), at: [0, 9.6, 0], w: tall() ? 14.5 : 17, h: 23 }, 1.7); hoist(); fill(true); }, until: () => !S.up && tent.k > 0.96 && L.st > 2.2 },
      { id: 'air', say: 'The same Moon, the same crate. Only the air is new. <b>Let go!</b>', enter: () => { S.lock = false; L.show(go); }, until: () => S.end > 1.2 && S.hitA > 0, hint: 'Press the yellow button.', after: 9 },
    ]);
    const p1 = V();
    return {
      S, cloth, tent, drop, fill, go,
      free() { S.free = true; S.lock = false; L.show(tap); },
      update(dt, t) {
        tent.update(dt); S.air = smooth(0.35, 0.95, tent.k); const n = Math.max(1, Math.round(dt * 120)), h = dt / n;
        if (S.up) { const u = S.up; u.t += dt; const k = smooth(0, 1, u.t / u.sec); cloth.hook.lerpVectors(S.from, hook, k); const reach = cloth.hook.y - (HANG - H); S.a = Math.max(0, Math.min(H, reach)); S.b = u.b + (H - u.b) * k; if (u.t >= u.sec) ready(); }
        if (S.on) for (let i = 0; i < n; i++) {
          S.t += h; const o = S.air * clamp((cloth.open - 0.2) / 0.25, 0, 1);
          if (!S.hitA) { S.va += (G - G * o * (S.va / VT) ** 2) * h; S.a -= S.va * h; if (S.a <= 0) { S.a = 0; S.hitA = S.va; land(-X, S.va); } } if (!S.hitB) { S.vb += (G - S.air * 0.004 * S.vb * S.vb) * h; S.b -= S.vb * h; if (S.b <= 0) { S.b = 0; S.hitB = S.vb; land(X, S.vb); } }
        }
        if (S.hitA && S.hitB && S.on) { S.end += dt; if (S.end > (S.free ? 3 : 1e9) && !S.up) { hoist(1.6); L.rig.go(hang(), 1.6); L.wait(1.7).then(() => S.free && L.show(go)); } }
        if (S.on) follow(); crate.position.y = S.a; ham.position.y = S.b; ham.rotation.z = S.up || !S.hitB ? 0 : 0.1 * Math.sin(Math.min(1, S.end * 3) * 1.57); crate.rotation.z = S.on && S.air > 0.5 && !S.hitA ? 0.06 * Math.sin(S.t * 2.4) * Math.min(1, S.t) : 0;
        eye.set(-X, S.a + EYE, 0); cloth.load.copy(eye); cloth.box.y = S.a; cloth.wind = S.hitA && S.air ? [-1.1, 0.3] : [0.15 * Math.sin(t * 1.3), 0.12 * Math.cos(t)]; cloth.update(dt, G, S.air * (S.hitA ? 0.4 : S.up ? 0.25 : 1));
        hooks[0].set(cloth.hook ? cloth.hook.y + 0.02 : S.on && S.t < 0.6 ? HANG : HANG + 0.5 * smooth(0.6, 1.4, S.t)); hooks[1].set((S.on ? H : S.b) + ham.userData.up + (S.on ? 0.5 * smooth(0.6, 1.4, S.t) : 0)); const j = S.on ? smooth(0, 0.12, S.t) : S.up ? 1 - smooth(0, 0.3, S.up.t) : 0; hooks.forEach(q => q.jaws(j));
        if (S.on && !S.hitB && S.t > 1.2 && S.air < 0.2) L.tag('side', 'side by side!', () => p1.set(0, (S.a + S.b) / 2 + 0.5, 0), { side: 't', gap: 4 }); else L.untag('side');
        let c = 0; for (const b of bits) { b.t += dt; const k = b.air ? Math.exp(-dt * 5) : 1; b.vx *= k; b.vy = b.vy * k - (b.air ? 0.12 : G) * dt; b.vz *= k; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.t > b.l || b.y < -0.05) continue; const q = b.air ? b.t / b.l : 0; dust.set(c, b.x, b.y, b.z, b.r * (1 + 3 * q), b.vx, b.vy, b.vz, b.c, b.c * 0.98, b.c * 0.93, b.air ? 0.8 * (1 - q) : 1, 0); bits[c++] = b; } bits.length = c; dust.count = c; dust.sync();
        // The air in the tent: motes that drift, and are carried along by the open cloth.
        let m = 0; if (tent.k > 0.06 && S.air >= 0) { const mid = cloth.mid || [0, 0, 0], y0 = eye.y, y1 = cloth.p[1] + 0.3, w = S.on && !S.hitA ? S.va : 0; for (const q of M) { if (!q.on || !tent.inside(q.x, q.y, q.z, 0.25)) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 6.8; q.x = Math.cos(a) * r; q.z = Math.sin(a) * r; q.y = Math.random() * tent.h * tent.k; q.on = true; q.vx = q.vy = q.vz = 0; q.age = 0; if (!tent.inside(q.x, q.y, q.z, 0.3)) { q.on = false; continue; } } q.age += dt; const dx = q.x - mid[0], dz = q.z - mid[2], r = Math.hypot(dx, dz) || 0.01, R = 1.7 * cloth.open; let ux = 0.16 * Math.sin(t * 0.5 + q.f + q.y * 0.6), uy = 0.12 * Math.cos(t * 0.4 + q.f * 2 + q.x), uz = 0.16 * Math.cos(t * 0.45 + q.f + q.y * 0.5); if (tent.goal && tent.k < 0.97) uy += 5 * (1 - tent.k) + 0.8; if (w > 0.2 && q.y > y0 && q.y < y1 + 1.5) { const under = q.y < y1; if (r < R && under) uy -= w; else if (r < R * 1.9) { const s = smooth(R * 1.9, R, r); if (under) { ux += dx / r * w * 0.55 * s; uz += dz / r * w * 0.55 * s; uy += w * 0.5 * s; } else { ux -= dx / r * w * 0.5 * s; uz -= dz / r * w * 0.5 * s; uy -= w * 0.8 * s; } } } const k = 1 - Math.exp(-dt * 6); q.vx += (ux - q.vx) * k; q.vy += (uy - q.vy) * k; q.vz += (uz - q.vz) * k; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const s = Math.hypot(q.vx, q.vy, q.vz); motes.set(m++, q.x, q.y, q.z, 0.045, q.vx, q.vy, q.vz, 0.86 - 0.15 * Math.min(1, s), 0.95, 1, clamp(q.age * 2, 0, 1) * (0.3 + 0.45 * Math.min(1, s * 0.8)), 0); } } motes.count = m; motes.sync();
      },
      dispose() {},
    };
    function land(x, v) { const A = x < 0; thud(x, v); L.play(v > 3 ? 'crash' : 'touchdown', S.air > 0.5 ? 0.4 : 0.16, v > 3 ? 0.8 : 1.1); L.rig.shake = v * 0.25; L.tag(A ? 'ka' : 'kb', kmh(v), () => p1.set(x + (A ? -0.75 : 0), A ? 0.7 : 3.5, 0.6), { side: A ? 'l' : 't', col: v > 3 ? '#ff9d84' : '#a8f08e' }); if (A && v < 3) { L.shout('Soft!', '', 1.3); L.play('hoop', 0.5); } else if (S.hitA && S.hitB && Math.abs(S.hitA - S.hitB) < 0.1 && !S.free) L.shout('Together!', '', 1.3); }
  },
};
