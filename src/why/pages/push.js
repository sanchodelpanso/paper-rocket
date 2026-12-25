// What does a rocket push against? A cannon on a railway wagon throws iron balls and rolls the other way. Then the whole lawn goes up on a very long pole
// to where the air ends, the child puts a flag beside the track where the same ball will bring the cannon there, and it rolls just as far; and a rocket throws gas instead of balls.
// One ball and SEC seconds, down here and up there: a peg beside the track keeps how far it came. Frame: pad (metres).
import * as THREE from 'three';
import { mesh, matte, Arrow } from '../../garage/things.js';
import { Grains } from '../../garage/air.js';
import { Cotton } from '../../view/cotton.js';
import { cannon, ball, island, Mast, wagon, toyRocket } from '../props.js';
import { G0, R, clamp, smooth } from '../../sim/planet.js';
import { AIR } from '../../sim/size.js';

const TOP = 0.55, RAIL = 0.2, START = -7.2, LEFT = -10.4, RIGHT = 10.4, UP = 1150 * AIR, BALL = 10.5, KICK = 0.95, MUZZLE = -1.72, AXIS = 1.415, SEC = 3.5, FRONT = 2.15, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), out = t => 1 - (1 - t) ** 3;

export default {
  frame: 'pad', at: [32, 24], box: 17, title: 'What does a rocket push against?', limit: [40, 8, 30],
  view: { at: [-5.4, 2.1, 0], w: 19, h: 8.4, az: -12, el: 9, fov: 36 },
  take: 'It throws hot <b>gas</b> one way, and that pushes it the other way. It needs no air to push on.',
  build(L) {
    const G = L.G, S = { x: START, v: 0, shots: 0, up: 0, h: 0, wait: 0, cool: 0, kick: 0, balls: [], roll: 0, since: 9, mode: 'cannon', power: 0, fly: null, gone: 0, pegs: [], run: -1 }, tall = () => innerWidth < innerHeight, base = L.add(new THREE.Group()); base.position.y = TOP; const land = island({ l: 30, w: 8.5 }); base.add(land); const mast = new Mast(base, { r: 0.9, top: 1.8, max: UP + 60 });
    const car = new THREE.Group(); base.add(car); const cart = wagon({ l: 4.3 }); cart.position.y = RAIL; car.add(cart); const gun = cannon(); gun.scale.setScalar(2.4); gun.rotation.y = Math.PI; gun.position.set(-0.45, RAIL + 0.7 + 0.715, 0); car.add(gun);
    const PILE = [[0, 0, -0.24], [0, 0, 0.24], [0.46, 0, -0.24], [0.46, 0, 0.24], [0.23, 0.34, 0], [-0.23, 0.34, 0]], pile = PILE.map(p => { const b = ball(0.225); b.position.set(1.35 + p[0], RAIL + 0.93 + p[1], p[2]); car.add(b); return b; }), RK = toyRocket(); RK.rotation.z = -Math.PI / 2; RK.position.set(0.1, RAIL + 1.28, 0); RK.visible = false; car.add(RK); const blocks = []; for (const x of [-0.8, 0.8]) { const m = mesh(new THREE.BoxGeometry(0.2, 0.34, 1.05), matte('#a8683a'), car); m.position.set(x, RAIL + 0.84, 0); m.visible = false; blocks.push(m); }
    // Pegs beside the track: where the front of the wagon stood at the start, after one ball with air, and after one ball without.
    const peg = (x, col) => { const g = new THREE.Group(); base.add(g); mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 14), matte('#fff6e0'), g).position.y = 0.475; mesh(new THREE.SphereGeometry(0.15, 20, 14), matte(col, { emissive: col, emissiveIntensity: 0.2 }), g).position.y = 1.02; mesh(new THREE.BoxGeometry(0.09, 0.03, 1.5), matte('#fff6e0'), g).position.set(0, 0.015, -0.6); g.position.set(x, 0, 1.75); g.userData.t = 0; S.pegs.push(g); return g; }, gate = k => START + FRONT + k * ((S.pegs[1]?.position.x ?? START + FRONT + 3.1) - START - FRONT), spot = k => () => p3.set(gate(k), TOP, 2.5);
    const push = new Arrow(L.set, '#ff8a2a', { r: 0.1 }), back = new Arrow(L.set, '#4aa8ff', { r: 0.1 }), puffs = new Cotton(L.set, 110, { shadow: true }), gas = L.fx.add(new Grains(L.fx, { max: 1400, stretch: 0.018, px: 1.3, order: 3, shine: 0.2 })), bits = [];
    push.show(false); back.show(false); const go = L.button('right', { label: 'Throw a ball!', key: 'Space', kind: 'gold big', hold: true, onDown: () => S.mode === 'cannon' ? shoot() : 0 });
    const air = () => Math.exp(-S.h / 420) * smooth(1000, 860, S.h), grav = () => G0 * (R / (R + S.h)) ** 2, floor = (x, z) => Math.abs(x) < 14.7 && Math.abs(z) < 4 ? TOP : S.h > 5 ? -400 : -0.1;
    function shoot() {
      if (S.cool > 0 || S.busy || G.leaving) return; S.cool = 0.42; S.shots++; S.since = 0; S.halt = false; if (S.pegs.length === (S.h > 900 ? 2 : 1)) { S.run = 0; go.enable(false); } const p = pile.filter(b => b.visible).at(-1); if (p) p.visible = false; if (!pile.some(b => b.visible)) L.wait(0.5).then(() => { pile.forEach(b => { b.visible = true; }); L.play('pop', 0.4, 0.8); });
      const b = ball(0.225, '#ff6a4a'); b.position.set(S.x + MUZZLE, TOP + RAIL + AXIS, 0); L.add(b); S.balls.push({ m: b, vx: S.v - BALL, vy: 0, t: 0, n: 0 }); if (S.balls.length > 9) { const o = S.balls.shift(); o.m.removeFromParent(); } S.v += KICK; S.kick = 1; S.last = b; L.play('whoomph', 0.6, 1.25); L.rig.shake = 0.5; const a = air();
      for (let i = 0; i < 9; i++) puffs.spawn(S.x + MUZZLE - 0.1, TOP + RAIL + AXIS, 0, -2 - Math.random() * 4, (Math.random() - 0.4) * 1.6, (Math.random() - 0.5) * 1.6, 0.16 + Math.random() * 0.14, a > 0.1 ? 1.1 + Math.random() * 0.6 : 0.5, '#ffffff', { grow: a > 0.1 ? 2.8 : 5, drag: a > 0.1 ? 3 : 0.4 });
      if (S.shots === 1) { L.tag('b1', 'the ball: that way', () => p1.set(S.x + MUZZLE - 0.9, TOP + 3.1, 0), { side: 't', col: '#8fd0ff' }); L.tag('b2', 'the cannon: this way', () => p1.set(S.x + 1.2, TOP - 0.25, 0.9), { side: 'b', col: '#ffc08a' }); L.wait(2.3).then(() => L.untag('b1', 'b2')); }
    }
    const view = { ...L.def.view, at: [...L.def.view.at] }, frame = () => { const t = tall(), f = S.fly && S.fly.t < 3 ? S.fly : null, x = f ? f.x : S.x, k = 1 - Math.exp(-(S.dt || 0.016) * (f ? 7 : 3.4)), wide = f ? 1 + Math.min(0.7, f.t * 0.5) : 1; view.w = (t ? 10.5 : 19) * wide; view.h = (t ? 11 : 8.4) * wide; view.at[0] += ((f ? x - 1 + f.vx * 0.13 : S.mode === 'rocket' ? clamp(x * 0.8 + 1, -5, 9) : t ? L.stepId === 'one' ? -4.9 : /^(bet|there|so)$/.test(L.stepId) ? -3.8 : clamp(x + 0.4, -9, 9) : clamp(x * 0.55 - 1.4, -5.4, 3)) - view.at[0]) * k; view.at[1] += ((f ? f.y + f.vy * 0.1 : 2.1) - view.at[1]) * k; };
    const swap = on => { S.mode = on ? 'rocket' : 'cannon'; gun.visible = !on; pile.forEach(b => { b.visible = !on; }); RK.visible = on; blocks.forEach(b => { b.visible = on; }); for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28; puffs.spawn(S.x + Math.cos(a) * 1.2, TOP + 1.7 + Math.random(), Math.sin(a) * 0.8, Math.cos(a) * 2.4, 1.2, Math.sin(a) * 2.4, 0.3, 0.9, '#fff6e0', { grow: 2, drag: 3 }); } L.play('pop', 0.6, 0.7); };
    const home = () => { S.fly = null; S.x = START; S.v = 0; S.roll = 0; car.position.set(START, 0, 0); cart.position.set(0, RAIL, 0); cart.rotation.z = 0; cart.visible = true; car.add(RK); RK.position.set(0.1, RAIL + 1.28, 0); RK.rotation.set(0, 0, -Math.PI / 2); RK.visible = S.mode === 'rocket'; blocks.forEach(b => { b.visible = S.mode === 'rocket'; }); const s = land.userData.stops[1]; s.rotation.z = S.mode === 'rocket' ? -1.45 : 0; };
    L.script([
      { id: 'one', view, sec: 0, say: 'A cannon on wheels, and iron balls as heavy as a dog. <b>Throw one!</b>', enter: () => peg(START + FRONT, '#ffffff'), until: () => S.pegs.length > 1 && S.since > SEC + 1.3, hint: 'Press the yellow button, or the space bar.', after: 9 },
      { id: 'more', say: 'The ball goes that way, so the cannon goes <b>this way</b>. Throw more, quickly!', enter: () => L.untag('k1'), until: () => S.shots > 4 && S.since > 0.9, hint: 'Every ball makes it faster. Go on!', after: 10 },
      { id: 'up', say: 'Up we go, on the <b>longest pole</b> in the world!', enter: () => { S.busy = S.brake = true; L.show(go, false); if (S.pegs.length < 2) peg(gate(1), '#4aa8ff'); L.loop('servo', 0.3, 0.8); }, update: () => { const k = clamp(L.st / 4.4, 0, 1), e = k * k * (3 - 2 * k); S.h = UP * e; G.lift(S.h); G.heaven(smooth(250 * AIR, 1050 * AIR, S.h)); mast.set(S.h); view.el = 9 + 13 * smooth(0.3, 1, k); }, until: () => L.st > 4.5, leave: () => { S.brake = false; S.x = START; S.v = 0; L.loop('servo', 0, 1); L.play('touchdown', 0.3, 1.4); } },
      { id: 'bet', enter: () => { L.point('Not a whiff of <b>air</b> up here. One ball again: how far will the cannon roll this time? <b>Put your flag there!</b>', [{ id: 'none', label: 'It stays here', at: spot(0), side: 'b' }, { id: 'less', label: 'Only this far', at: spot(0.5), side: 't' }, { id: 'same', label: 'As far as before', at: spot(1), side: 'b' }]).then(id => { S.bet = id; }); }, until: () => !!S.bet },
      { id: 'there', say: 'Your flag is set. <b>Throw!</b>', enter: () => { S.busy = false; L.show(go); }, until: () => S.pegs.length > 2 && S.since > SEC + 0.7, hint: 'Press the yellow button.', after: 8 },
      { id: 'so', say: 'With air or without, <b>just as far!</b> The ball itself gives the push, not the air.', enter: () => { S.halt = true; L.judge('same'); }, ok: 'And a rocket?' },
      { id: 'gas', say: 'A rocket throws <b>gas</b>: millions of tiny balls, terribly fast. <b>Hold the button!</b>', enter: () => { L.untag(); for (const g of S.pegs) g.visible = false; swap(true); S.halt = false; S.brake = true; go.label('Fire!'); L.wait(0.7).then(() => { home(); S.brake = false; }); }, until: () => S.fly && S.fly.t > 1.7, hint: 'Press and hold <b>Fire!</b>', after: 9 },
    ]);
    // Specks of gas: born at the nozzle, fast, thrown back; in the air they slow down and spread.
    const blow = (dt, x, y, a, v) => { const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 9 && bits.length < 1390; i++) { const q = (Math.random() - 0.5) * 0.5, u = 15 + Math.random() * 9, d = [-c * Math.cos(q) + s * Math.sin(q) * 0.6, -s * Math.cos(q) - c * Math.sin(q) * 0.6], k = Math.random() * dt; bits.push({ x: x + d[0] * u * k, y: y + d[1] * u * k + (Math.random() - 0.5) * 0.25, z: (Math.random() - 0.5) * 0.3, vx: v[0] + d[0] * u, vy: v[1] + d[1] * u, vz: (Math.random() - 0.5) * 5, t: 0, l: 0.7 + Math.random() * 0.6, r: 0.045 + Math.random() * 0.05 }); } };
    const p1 = V(), p2 = V(), p3 = V(), p4 = V();
    return {
      S, shoot, go, free() { S.free = true; },
      update(dt, t) {
        S.dt = dt; S.cool -= dt; S.since += dt; S.kick = Math.max(0, S.kick - dt * 0.9); const a = air(), hold = S.mode === 'rocket' && go.down && !G.leaving; S.power += ((hold ? 1 : 0) - S.power) * Math.min(1, dt * 9); if (S.power < 0.01) S.power = 0;
        if (S.fly) {   // off the end of the rails: the rocket flies on by itself, the wagon falls
          const f = S.fly; f.t += dt; const k = f.t < 1.1 || hold ? 1 : 0; f.p = k; f.a += (0.95 - f.a) * dt * 0.7; f.vx += Math.cos(f.a) * 17 * k * dt; f.vy += (Math.sin(f.a) * 17 * k - grav() * (f.t < 0.5 ? 0.35 : 1)) * dt; f.x += f.vx * dt; f.y += f.vy * dt; RK.position.set(f.x, f.y, 0); RK.rotation.z = f.a - Math.PI / 2; f.cy -= f.cv * dt; f.cv += grav() * dt; f.cx += f.v0 * dt; cart.position.set(f.cx - car.position.x, f.cy - TOP, 0); cart.rotation.z -= dt * 1.3; cart.visible = f.cy > -60; if (k) blow(dt, f.x - Math.cos(f.a) * 1.7, f.y - Math.sin(f.a) * 1.7, f.a, [f.vx, f.vy]); RK.userData.flame.set(k, 0.3 + 0.7 * a, t); if (f.t > (S.free ? 3.2 : 4.5)) { home(); L.play('pop', 0.4); }
        } else {
          if (S.brake) { S.v *= Math.exp(-dt * 5); S.x += (START - S.x) * (1 - Math.exp(-dt * 2.6)); }
          S.v += S.power * 5.2 * dt; S.v *= Math.exp(-dt * (S.halt ? 1.6 : 0.02 + 0.02 * a)); S.x += S.v * dt; if (S.x < LEFT) { S.x = LEFT; S.v = Math.abs(S.v) * 0.4; } if (S.x > RIGHT && S.mode === 'cannon') { S.x = RIGHT; if (S.v > 0.4) { L.play('crash', 0.25, 1.4); L.rig.shake = S.v * 0.6; } S.v *= -0.35; }
          if (S.mode === 'rocket' && S.x > 13.4) { S.fly = { t: 0, x: S.x + 0.1, y: TOP + RAIL + 1.28, a: 0, vx: S.v, vy: 0.6, v0: S.v, cx: S.x, cy: TOP + RAIL, cv: 0, p: 1 }; L.set.add(RK); blocks.forEach(b => { b.visible = false; }); L.shout('Whee!', '', 1.2); L.play('takeoff', 0.4); }
          car.position.x = S.x; cart.userData.roll(S.x); const w = Math.floor(S.x / 0.62); if (w !== S.w && Math.abs(S.v) > 0.3) { S.w = w; L.play('tick', Math.min(0.14, Math.abs(S.v) * 0.03), 0.7); }
          if (S.power > 0.02) blow(dt, S.x - 1.6, TOP + RAIL + 1.28, 0, [S.v, 0]); RK.userData.flame.set(S.power, 0.3 + 0.7 * a, t);
        }
        if (S.run >= 0) {   // the stopwatch
          const was = Math.floor(S.run); S.run += dt; if (Math.floor(S.run) > was) L.play('tick', 0.5, 1.1); L.hold(S.run / SEC);
          if (S.run >= SEC) { const up = S.h > 900; S.run = -1; L.hold(-1); peg(S.x + FRONT, up ? '#ff8a2a' : '#4aa8ff'); L.play('pop', 0.6, 0.9); L.tag('k1', up ? 'with air<br><span style="color:#ffc08a">without air</span>' : 'one ball: this far', () => p4.set(S.pegs[1].position.x, TOP + 1.05, 1.75), { side: 't', col: '#8fd0ff' }); go.enable(true); }
        }
        for (const g of S.pegs) { g.userData.t += dt; const q = Math.min(1, g.userData.t / 0.28); g.position.y = 2.4 * (1 - q * q) + (q < 1 ? 0 : 0.12 * Math.exp(-(g.userData.t - 0.28) * 7) * Math.abs(Math.sin((g.userData.t - 0.28) * 13))); }
        gun.position.x = -0.45 + 0.34 * S.kick ** 3; L.loop('rocket', 0.42 * Math.max(S.power, S.fly?.p || 0) * (S.fly ? Math.max(0, 1 - S.fly.t / 4) : 1), 0.9);
        const l = S.kick > 0.05 && S.mode === 'cannon' ? 2.7 * smooth(0, 0.35, S.kick) : 0; if (l && S.last) { push.set(p1.set(S.x + 2.4, TOP + RAIL + 0.6, 0), l, 0, 0); back.set(p2.copy(S.last.position).add(V(-0.3, 0, 0)), -l, 0, 0); } else { push.show(false); back.show(false); }
        const gr = grav(); for (const b of S.balls) { b.t += dt; const m = b.m, k = Math.exp(-dt * 0.12 * a); b.vx *= k; b.vy = b.vy * k - gr * dt; m.position.x += b.vx * dt; m.position.y += b.vy * dt; m.rotation.z -= b.vx / 0.225 * dt; const f = floor(m.position.x, 0) + 0.225; if (m.position.y < f && f > -100 && m.position.y > f - 1.2) { m.position.y = f; if (b.vy < -0.8) { L.play('touchdown', Math.min(0.3, -b.vy * 0.035), 1.5); if (a > 0.1) for (let i = 0; i < 4; i++) puffs.spawn(m.position.x, f - 0.15, 0, (Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2, 0.12, 0.7, '#d9cfa8', { grow: 2, drag: 3 }); b.vy *= -0.42; } else b.vy = 0; b.vx *= Math.exp(-dt * 1.1); } } S.balls = S.balls.filter(b => { const keep = b.m.position.y > -90 && b.t < 14; if (!keep) b.m.removeFromParent(); return keep; });
        puffs.step(dt); let n = 0; for (const b of bits) { b.t += dt; if (b.t > b.l) continue; const k = Math.exp(-dt * 3.5 * a); b.vx *= k; b.vy *= k; b.vz *= k; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const q = b.t / b.l; gas.set(n, b.x, b.y, b.z, b.r * (1 + q * 1.6), b.vx, b.vy, b.vz, 1, 0.86 - q * 0.45, 0.45 - q * 0.3, 1 - q * q, q < 0.4 ? 1 : 0); bits[n++] = b; } bits.length = n; gas.count = n; gas.sync(); frame();
      },
      dispose() { puffs.end(); },
    };
  },
};
