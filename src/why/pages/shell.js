// Why does the satellite wear a shell? On its way up a rocket flies into a wind of its own making, 850 km/h here. First on the lawn, under a wind machine: without its shell the glass satellite is taken apart,
// feelers, wings and panes, with a sound for every pane. With the shell on, the same wind slides round it, and inside nothing stirs. Then the rocket flies up, and
// the child slides the height, drops the shell where it likes and counts the pieces; from 1,590 m on nothing breaks, and the shell opens like a flower among the stars.
// The push of the wind is half the air's density times the speed squared, with the game's own air (sim/rocket.js). The satellite bears what bare glass bears in Mission 7 (BARE); at 850 km/h that is 1,590 m.
// Shown otherwise than it is: the rocket waits at the height that is chosen while the wind goes on, the air streams about fourteen times slower than it would, and a fan could never blow this hard.
// Frame: pad (metres). The stage climbs along (Ride in _lawn.js), so all that stands still in the world hangs in `land`; the satellite and its shell live in `top`, whose origin is the satellite's foot.
import * as THREE from 'three';
import { Cotton } from '../../view/cotton.js';
import { Grains } from '../../garage/air.js';
import { Ship } from '../ship.js';
import { Crowd } from './_air.js';
import { WindMachine } from './_fan.js';
import { Ghost, Rods, Satellite, Shell, Sweep, bareR, shellR, silo } from './_glass.js';
import { Bits } from './_tin.js';
import { Ride, beside, clearSky, orSpace, still } from './_lawn.js';
import { BARE, density, SPACE } from '../../sim/rocket.js';
import { R, clamp, smooth } from '../../sim/planet.js';
import { AIR } from '../../sim/size.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, D = Math.PI / 180, PI = Math.PI;
const SPEED = 850 / 3.6, BEAR = BARE.high, FOOT = 1.05, BELOW = 9.85, SAFE = 1590, SHOWN = 12, AZ = -9;   // m/s · Pa the satellite can bear · how high its foot stands over the grass, and how much rocket is under it (m) · from here on nothing breaks (m) · how fast the wind is drawn (m/s)
const thick = h => density(h) / density(0), press = h => 0.5 * density(h) * SPEED * SPEED / BEAR;
const NOTES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33].map(n => 392 * 2 ** (n / 12)), TUNE = [0, 3, 5, 8, 6, 5, 8, 10, 8, 10, 12, 14];   // a note for every pane · the tune it plays when all is well

export default {
  frame: 'pad', at: [33, 25], hour: 16.6, box: 15, title: 'Why does the lantern wear a shell?', limit: [40, 6, 30],
  view: { at: [0, 3.75, 0], w: 9.6, h: 8, az: AZ, el: 4, fov: 38 },
  take: 'Fast, thick air hits <b>like a wall</b>, and the shell takes the blow. Up where the air is thin, it is <b>only weight</b>.',
  build(L) {
    const G = L.G, tall = () => innerWidth < innerHeight, low = () => innerHeight < 500 && !tall(), land = L.add(new THREE.Group()), top = L.add(new THREE.Group()), p1 = V(), p2 = V(), p3 = V();
    const S = { mode: 'lawn', h: 0, goal: 0, v: 0, py: 0, blow: 0, wind: 0, wrap: 0, over: 0, lock: true, tries: 0, at: 0, best: 0, sing: -1, fire: 0, puff: 0, chip: '', name: '' };
    // ---------- What stands there ----------
    land.add(silo()); const fan = new WindMachine(land, { r: 2.15, h: 6.8, reach: 3.3, aside: 2.25 }); fan.set(0);
    const ship = new Ship(G.game.view, ['fins', 'engine_l', 'tank_s', 'decoupler', 'engine_l', 'tank_s', 'fairing_base']); ship.g.rotation.y = PI / 2; L.add(ship.g);
    const sat = new Satellite(top, G.game.view, (kind, i) => broke(kind, i)), shell = new Shell(top, G.game.view, { x: tall() ? 2.15 : 3.15, z: tall() ? -2 : -1.2, y: -FOOT }), ghost = new Ghost(L.fx);
    const outside = new Rods(top, [0, PI].map((turn, i) => ({ at: [i ? -1.24 : 1.24, -0.12, 0.12], turn, lean: PI / 2 - 0.05, wind: PI, len: tall() ? 1.0 : 1.35, r: 0.022, ball: 0.1, color: '#e2331f', wire: '#59636e' })));
    const puffs = new Cotton(land, 260, { shadow: true }), bits = new Bits(L.fx, 120), sweep = new Sweep(L.fx), glow = L.fx.add(new Grains(L.fx, { max: 1, soft: 1, shine: 0, add: true, order: 5 }));
    const hull = y => lerp(bareR(y), shellR(y), S.wrap), stream = new Crowd(L.fx, { max: innerWidth < 900 ? 300 : 430, wide: 2.1, up: 5.3, down: 1.0, size: 0.068, hull, tip: 1.6, L: 1.15, dam: 0.42 });
    // ---------- Controls ----------
    const slide = L.slider('left', { label: 'Height', min: 100, max: SPACE, value: 300, fmt: v => String(Math.round(v / 10) * 10), unit: ' m', vertical: true, keys: ['ArrowDown', 'ArrowUp', 'KeyS', 'KeyW'], onChange: v => { S.goal = Math.round(v / 10) * 10; } }), bAir = L.bar('right', { label: 'Air', min: 0, max: 1, col: '#7cc8ff' }), go = L.button('right', { label: 'Wind on!', key: 'Space', kind: 'gold big', onClick: () => press1() }); bAir.el.style.width = '112px'; slide.el.style.width = '92px'; slide.el.style.flex = '0 0 auto'; slide.el.style.justifySelf = 'start'; L.show([slide, bAir, go], false); const name = t => { if (S.name !== t) { S.name = t; go.label(t); } };
    // ---------- The camera ----------
    const view = { ...L.def.view, at: [...L.def.view.at] }, ride = new Ride(L, land, view), lift = h => h * h / (h + 5), down = h => Math.max(4, Math.acos(R / (R + h)) / D - 7), Y = () => FOOT + S.h - ride.H, look = {
      lawn: () => ({ at: [0, tall() ? 3.4 : low() ? 3.3 : 3.75, 0], w: tall() ? 5.6 : 9.6, h: low() ? 6.9 : 8, az: AZ, el: 4, fov: 38 }),
      glass: () => ({ at: [0, Y() + 0.95, 0], w: tall() ? 4.1 : 5.6, h: tall() ? 5 : low() ? 3.7 : 4.2, az: AZ, el: 6, fov: 38 }),
      shell: () => ({ at: [0, Y() + 2.15, 0], w: tall() ? 4.7 : 8, h: low() ? 6 : 6.6, az: AZ, el: 4, fov: 38 }),
      start: () => ({ at: [0, Y() - 1.5 - 2.5 * smooth(2, 12, S.h), 0], w: tall() ? 9 : 15, h: 16, az: AZ, el: Math.max(5, down(S.h)), fov: 38 }),
      sky: () => beside(L, 0, Y() + 1.6, 5.6, { at: [0, Y() + 1.75, 0], w: tall() ? 4.7 : 8, h: low() ? 6 : 6.9, az: AZ, el: down(S.h), fov: 38 }),
      open: () => beside(L, 0, Y() + 0.95, 4.2, { at: [0, Y() + 0.95, 0], w: tall() ? 4.9 : 6.6, h: low() ? 4.4 : 4.9, az: AZ + 6 * Math.sin(S.over * 0.22), el: Math.max(9, down(S.h)), fov: 38 }),
    };
    // ---------- What happens ----------
    const bare = () => shell.mode === 'lawn' || shell.mode === 'free' || shell.mode === 'away' || shell.mode === 'open' && shell.a > 0.5 || shell.mode === 'closing', words = on => { if (S.free) L.say(on ? L.def.take : ''); };
    const wind = (q, out) => {   // the wind for loose things, in the frame of `top`: down with the stream, out over the plate and over the grass
      const r = Math.hypot(q.x, q.z) || 1e-3, W = S.wind * SHOWN, lawn = S.mode === 'lawn', plate = smooth(1.5, 0.15, q.y) * smooth(-0.2, 0, q.y) * smooth(2.1, 1.2, r), grass = lawn ? smooth(1.1, 0.1, q.y + FOOT) : 0, o = Math.max(plate, grass), near = lawn ? smooth(3.4, 2.3, r) : 1, side = W * o * Math.min(1, 2.2 / r) / r; return out.set(q.x * side, -W * (1 - o) * near, q.z * side);
    };
    function broke(kind, i) {
      if (kind === 'home') { if (i < 15) L.chime(NOTES[i], 0.16, 0.5); else L.play('pop', 0.35, 1.5); return; }
      if (kind === 'pane') { const n = NOTES[14 - (S.pling = ((S.pling ?? -1) + 1) % 15)]; L.chime(n, 0.32, 0.9); L.chime(n * 2.76, 0.07, 0.4); const p = sat.panes[i].loose.p; bits.burst(p.x, p.y + top.position.y, p.z, 4, { v: 3, up: 0.5, r: 0.028, life: 0.8, glow: 0.8, colors: [[0.85, 0.96, 1], [1, 1, 1]] }); }
      else if (kind === 'rod') { L.play('spark', 0.35, 1.6); L.chime(210 + 40 * i, 0.2, 0.3); } else { L.play('crash', 0.35, 1.5); L.rig.shake = Math.max(L.rig.shake || 0, 1.2); }
    }
    function press1() { if (S.lock || G.leaving) return; if (S.act === 'storm') storm(); else if (S.act === 'dress') { S.act = ''; L.show(go, false); shell.close(1.15); L.play('servo', 0.45, 0.9); } else if (S.act === 'drop') drop(); else if (S.act === 'again') again(); }
    function storm() { S.act = ''; S.blow = 1; S.over = 0; S.storm = true; sat.joke = true; L.show(go, false); L.play('starter', 0.5, 0.9); L.say('And <b>wind!</b>'); }
    function drop() { S.act = ''; S.at = Math.abs(S.goal - S.h) < 12 ? S.goal : Math.round(S.h / 10) * 10; S.tries++; S.over = 0; S.told = false; S.mode = 'open'; ghost.go(0); go.enable(false); slide.enable(!!S.free); shell.drop(press(S.h) > 1); L.play('decouple', 0.8); L.play('spark', 0.4); L.rig.shake = 1.5; if (S.free) words(false); else L.say(''); for (let i = 0; i < 2; i++) bits.burst(0, top.position.y + 0.1, 0, 14, { v: 6, up: 0.5, r: 0.045, life: 0.9, glow: 0.7, flat: 0.7, colors: [[1, 0.86, 0.4], [1, 0.97, 0.85], [1, 0.62, 0.3]] }); }
    function again() {   // the wind takes a rest, or it would blow away again what comes back
      S.act = ''; S.mode = 'mend'; S.over = S.blow = 0; S.sing = -1; go.enable(false); S.wait = sat.mend(0.6, 0.045); S.pling = -1; shell.halves.forEach(h => { if (shell.mode === 'free') h.g.visible = false; });
    }
    function ready() { S.mode = 'sky'; S.act = 'drop'; S.blow = 1; if (S.tries && !S.free) L.say(press(S.goal) > 1 ? 'Slide it <b>higher</b>, and try again!' : 'Once more: <b>drop the shell!</b>'); name(tall() ? 'Drop it!' : 'Drop the shell!'); S.lock = false; go.enable(true); slide.enable(true); L.show([slide, go]); L.show(bAir, !(S.free && low())); if (S.free) words(true); }
    const big = (html, kind) => L.pop(`<span style="font-size:min(46px, 9vw, 9vh)">${html}</span>`, p3.set(0, top.position.y + (low() ? 2.3 : 2.75), 0), kind);
    function verdict() {
      S.told = true; const n = sat.gone, at = S.at, air = Math.round(thick(at) * 100); S.lost = n;
      if (n) { big(`${n} ${n === 1 ? 'piece' : 'pieces'} gone!`, 'bad'); if (!S.free) L.say(`At <b>${at} metres</b> there is still <b>${air}% of the air</b>. That is too much for glass!`); L.wait(S.free ? 1.4 : 2.6).then(() => { if (S.mode === 'open') again(); }); return; }
      const rec = !S.best || at < S.best; S.best = S.best ? Math.min(S.best, at) : at; sat.open = 1; S.sing = 0; S.beat = 0.5; L.play('servo', 0.3, 1.3); big('Not a scratch!', at <= SAFE + 40 ? 'ace' : 'clean');
      if (!S.free) { L.say(at > SAFE + 120 ? `Only <b>${air}% of the air</b> is left here. For the last ${at - SAFE} metres the shell was <b>only weight</b>.` : `Only <b>${air}% of the air</b> is left here. Too thin to hurt even glass!`); L.wait(5).then(() => { S.done = true; }); } else if (rec && S.tries > 1) L.play('checkpoint', 0.5); S.act = 'again'; name('Shell on!'); L.wait(1.6).then(() => { go.enable(true); slide.enable(true); });
    }
    // ---------- The script ----------
    L.script([
      { id: 'look', view, sec: 0, say: 'A lantern made of <b>glass</b>. On its way up, the wind hits it with <b>850 km/h</b>.', enter: () => { S.act = 'storm'; S.lock = false; L.show(go); }, until: () => S.after > 3.2, hint: () => S.act ? `Press the yellow button${orSpace}.` : still(L), after: 9 },
      { id: 'dress', say: 'All of it back in its place, and now the <b>shell!</b>', enter: () => { S.pling = -1; S.over = 0; L.wait(sat.mend(0.62, 0.05) + 0.15).then(() => { S.act = 'dress'; name('Shell on!'); go.enable(true); L.show(go); }); }, until: () => S.calm > 1.3, hint: () => S.act ? `Press the yellow button${orSpace}.` : still(L), after: 10 },
      { id: 'calm', say: 'The same wind! But now it <b>slides past</b>. Inside, not a breath.', enter: () => ghost.go(1), ok: 'Up we go!' },
      { id: 'up', say: 'The wind comes along: <b>850 km/h</b>, all the way up.', enter: () => { S.blow = 0; S.act = ''; L.show([slide, bAir, go], false); ghost.go(0); L.wait(0.5).then(() => { fan.swing(1); L.play('servo', 0.4, 1); }); L.wait(1.7).then(() => { if (L.stepId === 'up') launch(300); }); }, until: () => S.here > 0.5 },
      { id: 'try', say: 'The shell is heavy: off with it, <b>as low as you dare!</b> Slide the height, then drop it.', enter: () => { ready(); L.tag('feel', 'feelers in the wind', () => p2.set(1.5, top.position.y - 0.25, 0.1), { side: tall() ? 'b' : 'r', col: '#ffb09c' }); }, update: () => { if (S.tries) L.untag('feel'); }, until: () => !!S.done, hint: () => S.act === 'drop' ? S.tries && press(S.goal) > 1 ? 'Slide it <b>higher</b>. The red feelers outside show how hard the wind still pushes.' : `Press the yellow button${orSpace}.` : still(L), after: 11 },
    ]);
    function launch(h) {
      S.mode = 'up'; sat.joke = false; S.goal = h; slide.set(h, false); S.over = 0; S.here = 0; S.v = 0; S.py = -BELOW - 1; S.blow = 1; Object.assign(stream, { up: 6.6, down: 5, wide: 2.7 }); L.play('ignition', 0.7, 0.95); L.play('whoomph', 0.5, 0.8); L.rig.shake = 3; for (let i = 0; i < 60; i++) smoke(i / 60 * 6.283 * 7, 4 + Math.random() * 9, 0.6 + Math.random() * 3.6);
    }
    const smoke = (a, out, upward) => { const s = Math.sin(a); puffs.spawn(Math.cos(a) * 1.35, 0.3, s * 1.35, Math.cos(a) * out, upward, s * out * (s > 0 ? 0.6 : 1), (0.18 + 0.5 * Math.random() ** 2) * (1 - 0.45 * Math.max(0, s)), 1.2 + Math.random() * 1.3, Math.random() < 0.1 ? '#fff6e4' : '#ffffff', { grow: 2.7, drag: 1.9 }); };   // smaller in front, or it would hide the rocket
    return {
      S, go, press: press1, drop, again, slide, ride, look, sat, shell, ghost, fan, stream, outside, ship, G, thick, pressAt: press,
      free() { S.free = true; S.lock = false; L.show([slide, go]); L.show(bAir, !low()); },
      update(dt, t) {
        S.over += dt; const lawn = S.mode === 'lawn'; if (S.storm && S.after === undefined && S.blow === 0 && S.wind < 0.12) S.after = 0; if (S.after !== undefined) S.after += dt;
        // The wind: the machine needs two seconds to get going; in flight it is there at once.
        S.wind = S.blow ? Math.min(1, S.wind + dt / (lawn ? 1.9 : 0.8)) : S.wind * Math.exp(-dt * (lawn ? 2.6 : 3)); if (S.wind < 0.004) S.wind = 0;
        if (S.storm && S.blow && lawn && shell.mode === 'lawn' && sat.gone >= sat.total - 1 && S.over > 2.9) { S.blow = 0; }
        if (S.after !== undefined && !S.lastPane && S.after > 0.35) { S.lastPane = true; sat.pop(sat.last); L.wait(0.9).then(() => L.say('Oops. At that speed, air hits <b>like a wall!</b>')); }
        // The rocket: out of its silo, then as fast as one likes to where the slider stands.
        if (S.mode === 'up') { const lim = 26 * S.over + 460 * AIR * smooth(1.05, 1.9, S.over), d = S.goal - S.h; S.h += clamp(d * (1 - Math.exp(-dt * 4.5)), -lim * dt, lim * dt); if (d < 1.5) S.here += dt; } else if (!lawn) { const d = S.goal - S.h; S.h += clamp(d * (1 - Math.exp(-dt * 6)), -520 * AIR * dt, 520 * AIR * dt); }
        S.fire += ((lawn ? 0 : 1) - S.fire) * (1 - Math.exp(-dt * 9)); ride.lift(lift(S.h)); const H = ride.H, y = Y(), air = thick(S.h), load = S.wind * S.wind * press(S.h), off = bare(); bits.off = 0; top.position.y = y; ship.g.position.set(0, y - BELOW + ship.W.cm, 0); ship.fire(S.fire * (0.94 + 0.06 * Math.sin(t * 31)), clamp(air, 0, 1), t, 1);
        // The shell and the satellite.
        const floor = lawn ? -FOOT : null, pull = lawn ? 9.8 : 13; if (shell.step(dt, load, wind, floor, pull)) { L.play('touchdown', 0.6, 0.8); L.play('hoop', 0.25, 0.8); L.rig.shake = 1.4; if (lawn) { S.blow = 1; S.calm = 0; L.play('starter', 0.4, 1); } else if (S.mode === 'mend') ready(); } if (S.calm !== undefined && S.wind > 0.95) S.calm += dt;
        S.wrap += ((off ? 0 : 1) - S.wrap) * (1 - Math.exp(-dt * 9)); stream.tip = lerp(1.6, 4.4, S.wrap); sat.step(dt, off ? load : 0, wind, floor, pull, t); for (const r of outside.all) outside.bend(r, dt, load, t); if (lawn) for (const r of outside.all) r.x = Math.min(r.x, 0.62); outside.draw(); ghost.step(dt, top.position, on => shell.show(on));
        if (S.mode === 'open') { if (!S.told && S.over > (press(S.h) > 1 ? 1.1 : 1.5) && (S.over > 2.4 || sat.gone === S.was)) { if ((S.quiet = (S.quiet || 0) + dt) > 0.45) { S.quiet = 0; verdict(); } } else S.quiet = 0; S.was = sat.gone; if (S.told && !S.lost && sat.gone && !S.fell) { S.fell = true; S.sing = -1; S.act = ''; L.wait(1.3).then(() => { S.fell = false; if (S.mode === 'open') again(); }); } }
        if (S.mode === 'mend' && S.over > S.wait && shell.mode !== 'closing' && !shell.on) { shell.close(0.95); L.play('servo', 0.35, 1.1); }
        // When all is well it plays a tune, one pane for every note.
        if (S.sing >= 0) { S.beat -= dt; if (S.beat <= 0) { const n = TUNE[S.sing % TUNE.length], last = S.sing % TUNE.length === TUNE.length - 1; sat.light(n, 1); L.chime(NOTES[n], 0.24, last ? 1.6 : 0.7); L.chime(NOTES[n] / 2, 0.1, 0.8); S.glow = 1; S.sing++; S.beat = last ? 99 : 0.19; } } S.glow = Math.max(0, (S.glow || 0) - dt * 1.4); glow.count = S.sing >= 0 ? 1 : 0; glow.set(0, 0, y + 0.96, 0, 1.25, 0, 0, 0, 0.55, 0.8, 1, 0.16 + 0.3 * S.glow, 0); glow.sync();
        // The air: a crowd of bubbles, as many as there is air.
        stream.step(dt, top.position, SHOWN * S.wind, off ? Math.min(1.5, load) : Math.min(1.2, load * 0.25), lawn ? 1 : air, S.wind > 0.02 ? 0.85 * smooth(0, 0.25, S.wind) : 0, t); sweep.step(dt, lawn ? S.wind : 0, 0, 0.02 - H); fan.update(dt, lawn ? S.wind * 14 : 0);
        // Smoke: out of the silo first, then behind the rocket.
        if (S.mode === 'up') { if (S.h < 26) for (S.puff += dt; S.puff > 0.011; S.puff -= 0.011) smoke(Math.random() * 6.283, 3 + Math.random() * 9, 0.6 + Math.random() * 4); const d = S.goal - S.h, v = d * 4.5; for (const e = S.h - BELOW + FOOT - 2; S.py < e; S.py += 2.2 + Math.min(420, v) * 0.016) if (S.py > 1 && Math.random() < 0.35 + air) puffs.spawn((Math.random() - 0.5) * 0.9, S.py, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.6, -2 - Math.random() * 3, (Math.random() - 0.5) * 1.6, 0.75 + Math.random() * 0.4, 1.4 + Math.random() * 0.9, '#ffffff', { grow: 2.6, drag: 1.8 }); }
        // The camera.
        const goal = lawn ? S.storm && shell.mode === 'lawn' ? look.glass() : shell.mode === 'lawn' ? look.lawn() : L.stepId === 'up' ? look.lawn() : look.shell() : S.mode === 'up' && S.over < 1.7 ? look.start() : S.mode === 'open' && S.over > 0.35 || S.mode === 'mend' && shell.mode !== 'closing' ? look.open() : look.sky(); ride.ease(goal, 1 - Math.exp(-dt * (S.mode === 'up' ? 3.4 : 2.8)));
        if (!lawn) bAir.set(air, `${Math.round(air * 100)}%`); L.loop('rocket', S.fire * (S.mode === 'up' ? 0.55 : 0.2) * (0.3 + 0.7 * air), 0.95); L.loop('wind', S.wind * clamp(0.12 + 0.5 * air, 0, 0.6), 0.8 + 0.5 * S.wind); L.loop('fan', lawn ? 0.4 * S.wind : 0, 0.6 + 0.6 * S.wind);
        const c = S.free && S.best && !low() ? `★&nbsp;${S.best}&nbsp;m` : ''; if (c !== S.chip) { S.chip = c; L.score(c ? `<span>${c}</span>` : null); }
        bits.update(dt); puffs.step(dt);
      },
      arrive() { clearSky(L); S.over = 0; },
      dispose() { puffs.end(); ship.dispose(); },
    };
  },
};
