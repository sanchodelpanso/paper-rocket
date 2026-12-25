// Can a tiny push move a ship? First how tiny it is: the ion ship stands on its head on the toy Earth, and its blue wind just carries one sheet of paper; two are
// too heavy. Then the child puts a flag where the ship will get to, and up it goes: the child holds the button, and lap by lap the path winds outwards in a spiral of light. One lap gains next to nothing.
// But when the child lets go nothing gets lost either, and so it adds up, until the ship flies on the ring of the tiny moon Pebble, 16 km up.
// Frame: orbit (km, middle of the Earth). The path lies in the plane y = 0; the sums count in x (right) and y (away from the camera, −z of the page).
// True: the Earth's pull, the lap times, a push of 0.024 m/s² (the thruster of mission 13) along the way the ship flies: 8 to 10 laps, 2.6 toy days of 24 minutes.
// With half the push it takes twice as long and gets there just the same. Stretched: a real engine as weak as a sheet of paper needs months for such a way;
// ship, paper and Pebble are drawn a few hundred times too big; time runs 60 to 200 times faster. Left out: the shade behind the Earth, where the engine
// sleeps (the flight has it), the last bit of steering onto the ring, and the wait for Pebble: it comes along just when the ship gets there.
import * as THREE from 'three';
import { matte, mesh } from '../../garage/things.js';
import { Grains } from '../../garage/air.js';
import { Ship } from '../ship.js';
import { Trail, fall, pathOf } from '../lines.js';
import { Light } from './_light.js';
import { besideCard, flat, plain, touch } from './_space.js';
import { G0, R, clamp, smooth } from '../../sim/planet.js';
import { LOW_ORBIT } from '../../sim/orbit.js';
import { RING as PEBBLE } from '../../game/legs/spiral.js';

const PI = Math.PI, TAU = PI * 2, RAD = PI / 180, GM = G0 * R * R, RE = R / 1000, R0 = RE + LOW_ORBIT / 1000, RING = PEBBLE / 1000, BAND = [RING - 0.9, RING + 1.3], PUSH = 0.0236, DAY = 1440, DESK = 0.5, STAND = 0.6, HOVER = 1.55, SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047, 1175];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, wrap = a => a - Math.round(a / TAU) * TAU, rnd = Math.random, lapTime = r => TAU * Math.sqrt((r * 1000) ** 3 / GM), far = km => (km < 0.95 ? `${Math.round(km * 100) * 10} m` : `${km.toFixed(1)} km`), many = n => (n === 0.5 ? 'half a sheet' : n === 1 ? '1 sheet' : `${n} sheets`);
// A sheet of paper with lines on it, and what somebody drew there.
function writing() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 358; const g = c.getContext('2d'); g.fillStyle = '#fffdf5'; g.fillRect(0, 0, 256, 358); g.strokeStyle = '#a9cdea'; g.lineWidth = 3; for (let y = 48; y < 350; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } g.strokeStyle = '#ef9a92'; g.beginPath(); g.moveTo(40, 0); g.lineTo(40, 358); g.stroke();
  g.lineCap = 'round'; g.lineWidth = 8; g.strokeStyle = '#3f7fd6'; g.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU * 2.6, r = 18 + 62 * (i / 120) ** 1.5; g[i ? 'lineTo' : 'moveTo'](146 + Math.cos(a) * r, 176 + Math.sin(a) * r); } g.stroke(); g.fillStyle = '#e2ab3f'; g.beginPath(); g.arc(146, 176, 11, 0, TAU); g.fill(); const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4; return m;
}

export default {
  frame: 'orbit', hour: 13.6, title: 'Can a tiny push move a ship?', limit: [50, 20, 34], models: ['pebble'],
  view: { at: [0.3, RE + 1.2, 0], w: 5.6, h: 3.1, az: -14, el: 13, fov: 30 },
  take: 'In space nothing takes a push away again, so even a whisper <b>adds up</b>. All it needs is <b>time</b>.',
  build(L) {
    const tall = () => innerWidth < innerHeight, S = { place: 'desk', o: null, phase: 'wait', n: 1, on: 0, pow: 0, rate: 0, ang: 0, lap: 0, t: 0, top: R0, dir: 1, turn: 0, open: 0.13, hop: 0, coast: 0, band: 0, glow: 0, peb: 0.5, pebTo: 0, laid: 0, told: 0, off: 9, flips: 0, idle: 0, px: 1 }, p1 = V(), p2 = V(), p3 = V(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), UP = V(0, 1, 0);
    const start = () => { const v = Math.sqrt(GM / (R0 * 1000)); return { x: -R0, y: 0, vx: 0, vy: -v }; }; S.o = start();

    // ---------- The ship, and its blue wind ----------
    const hold = L.add(new THREE.Group()), ship = new Ship(L.G.game.view, ['probe'], { space: true }), cm = ship.W.cm, wings = ['wing_l', 'wing_r'].map(n => { const o = ship.items[0].kids[n]; o.userData.was = o.quaternion.clone(); return o; }); hold.add(ship.g);
    const wind = L.fx.add(new Grains(L.fx, { max: 460, stretch: 0.045, px: 0.9, add: true, soft: 0.8, shine: 0, order: 4 })), ions = Array.from({ length: 460 }, () => ({ d: -1 }));

    // ---------- The table on top of the world: the ship on its head, and paper ----------
    const table = L.add(new THREE.Group()), wood = matte('#a8683a'), dark = matte('#6d4227'), tex = writing(); table.position.y = RE + 0.02; table.scale.setScalar(DESK); mesh(new THREE.CylinderGeometry(0.78, 0.72, 0.13, 36), wood, table, false).position.y = STAND - 0.065; mesh(new THREE.TorusGeometry(0.77, 0.045, 8, 40).rotateX(PI / 2), dark, table, false).position.y = STAND - 0.03; for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU, l = mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.74, 10).translate(0, -0.32, 0), dark, table, false); l.position.set(Math.cos(a) * 0.5, STAND - 0.1, Math.sin(a) * 0.5); l.rotation.set(Math.sin(a) * -0.32, 0, Math.cos(a) * 0.32); }
    const shade = (r, x, z, o) => { const m = mesh(new THREE.CircleGeometry(r, 36).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#17324a', transparent: true, opacity: o, depthWrite: false }), table, false); m.position.set(x, 0.012, z); return m; }; shade(1.15, 0.12, 0, 0.3); shade(1.2, 2.45, 0.35, 0.26).scale.set(0.8, 1, 0.95);
    const pile = new THREE.Group(); pile.position.set(2.4, 0, 0.3); pile.rotation.y = -0.3; table.add(pile); for (let i = 0; i < 6; i++) { const m = mesh(new THREE.BoxGeometry(1.2, 0.05, 1.68), matte(i % 2 ? '#e8e2d2' : '#fffdf5'), pile, false); m.position.set((rnd() - 0.5) * 0.09, 0.035 + i * 0.056, (rnd() - 0.5) * 0.09); m.rotation.y = (rnd() - 0.5) * 0.12; } const cover = mesh(new THREE.PlaneGeometry(1.2, 1.68).rotateX(-PI / 2), matte('#ffffff', { map: tex }), pile, false); cover.position.y = 0.37;
    const paper = () => { const g = new THREE.PlaneGeometry(1.2, 1.68, 8, 10).rotateX(-PI / 2), m = mesh(g, matte('#ffffff', { map: tex, side: THREE.DoubleSide }), table, false); m.visible = false; return { m, g, flat: g.attributes.position.array.slice(), y: 0, v: 0, k: 0, bend: 0.1, f: rnd() * 6 }; }, sheets = [paper(), paper()];
    const curl = (s, t, wild) => { const P = s.g.attributes.position, a = s.flat; for (let i = 0; i < P.count; i++) { const x = a[i * 3], z = a[i * 3 + 2]; P.setY(i, -s.bend * (x * x * 0.9 + z * z * 0.42) + wild * (0.035 * Math.sin(t * 17 + x * 6 + s.f) * Math.abs(x) + 0.03 * Math.sin(t * 14 + z * 5) * Math.abs(z))); } P.needsUpdate = true; s.g.computeVertexNormals(); };
    const TOP = STAND + ship.h;   // where the engine blows out, metres over the table's ground
    function lay() {
      if (S.laid > 1 || S.busy || L.G.leaving || S.place !== 'desk') return; const s = sheets[S.laid], one = S.laid === 0; S.busy = true; L.hinted = true; layB.enable(false); s.m.visible = true; L.play('paper', 0.7); const from = V(2.4, 0.4, 0.3), to = V(0, one ? TOP + 2.7 : sheets[0].y + 0.75, 0);
      L.tween(0.85, k => { const e = smooth(0, 1, k); s.m.position.lerpVectors(from, to, e); s.m.position.y += 0.7 * Math.sin(k * PI); s.m.rotation.set(0.35 * Math.sin(k * PI), -0.3 * (1 - e) + 0.25 * e, -0.5 * Math.sin(k * PI)); s.bend = 0.1 + 0.25 * Math.sin(k * PI); }).then(() => {
        s.y = to.y; s.v = -1.2; s.k = 1; S.laid++; S.busy = false; L.play('puff', 0.3, 1.5);
        if (one) L.wait(1.7).then(() => { L.say('It floats: the wind is <b>just strong enough</b>. Can it carry two?'); layB.label('One more!'); layB.enable(true); L.play('pop', 0.3); });
        else { sheets[0].v -= 1.4; L.play('paper', 0.6, 0.8); L.show(layB, false); }
      });
    }

    // ---------- The path of light, the ring of Pebble, and Pebble ----------
    let light = new Light(L.fx), old = null; const ring = r => Array.from({ length: 181 }, (_, i) => [Math.cos(i / 180 * TAU) * r, 0, Math.sin(i / 180 * TAU) * r]), now = L.fx.add(new Trail(L.fx, { color: '#ffffff', w: 16, px: 1, dash: 0.62, alpha: 0, max: 130, flow: 0.5 })), rail = L.fx.add(new Trail(L.fx, { color: '#9be88a', w: 34, px: 1.2, alpha: 0, max: 190 })).set(ring(RING));
    const band = L.add(mesh(new THREE.RingGeometry(...BAND, 128).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#7fe07a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), null, false)); band.visible = false;
    const pebble = L.add(new THREE.Group()), rock = L.models.pebble?.root; if (rock) { pebble.add(rock); rock.visible = true; } pebble.visible = false;
    const beads = [], dots = L.fx.add(new Grains(L.fx, { max: 40, stretch: 0, px: 2.2, order: 3, soft: 0.35, shine: 0.5 })), stars = L.fx.add(new Grains(L.fx, { max: 190, stretch: 0, px: 1, add: true, soft: 0.9, shine: 0, order: 3 })), twinkle = Array.from({ length: 150 }, () => ({ u: rnd(), f: rnd() * TAU, s: 1.6 + rnd() * 2.4, x: (rnd() - 0.5) * 0.16, z: (rnd() - 0.5) * 0.16, k: 0.5 + rnd() })), sparks = [];
    // Where and when the ship meets the ring if it goes on pushing: Pebble is to be there at that moment.
    const meet = () => { const o = { ...S.o }, a = PUSH * S.n; let t = 0; while (Math.hypot(o.x, o.y) < RING * 0.985 && t < 9000) { const v = Math.hypot(o.vx, o.vy); fall(o, GM, 5, o.vx / v * a, o.vy / v * a); t += 5; } S.pebTo = wrap(Math.atan2(o.y, o.x) + 0.13 - TAU / lapTime(RING) * t - S.peb); };

    // ---------- Controls and words ----------
    const layB = L.button('right', { label: 'Lay on a sheet', key: 'Space', kind: 'gold big', onClick: lay }), pushB = L.button('right', { label: 'Push', key: 'Space', kind: 'blue big', hold: true }), again = L.button('left', { label: 'Once more', key: 'KeyR', onClick: () => { L.play('click', 0.4); reset(); } }), sheetS = L.slider('left', { label: 'Push', min: 0.5, max: 4, step: 0.5, value: 1, fmt: many, ends: ['weak', 'strong'], keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'], onChange: v => { S.n = v; } }); L.show([pushB, again, sheetS], false); L.onTap(pile, lay);
    const cry = (text, kind, sec, left, top, high = '20%') => { const s = L.shoutEl.style; s.scale = innerHeight < 520 ? '0.66' : ''; s.left = tall() ? '' : left; s.top = tall() ? high : top; L.shout(text, kind, sec); }, say = html => { if (L.stepId !== 'answer') L.say(html); };
    function reset() { if (S.phase === 'wait' && S.lap < 0.01) return; if (old) old.end(); old = light; old.u.uGrey.value = 1; old.u.uHot.value = 0; old.parts[0].mesh.visible = false; S.fade = 1; light = new Light(L.fx); Object.assign(S, { o: start(), phase: 'wait', ang: 0, lap: 0, t: 0, top: R0, dir: 1, coast: 0, flips: 0, rate: 0, told: 0, warned: false }); beads.length = 0; pushB.label('Push'); }
    function there() {   // on the ring
      const o = S.o; S.phase = 'there'; S.told = 0.01; S.a = Math.atan2(o.y, o.x); S.r = Math.hypot(o.x, o.y); S.flash = 1; S.wins = (S.wins || 0) + 1; const near = Math.abs(wrap(S.peb - S.a)) < 0.75; S.near = near; L.play('win', 0.55); L.play('checkpoint', 0.6); cry(`${near ? 'Hello,' : 'On the'}${tall() ? ' ' : '<br>'}${near ? 'Pebble!' : 'ring!'}`, 'good', 2, flat() ? '11.5%' : '13%', flat() ? '42%' : '21%', '17%'); if (!tall() && !flat()) L.shoutEl.style.scale = '0.8'; L.untag('gain'); if (L.stepId !== 'answer') pushB.enable(false);
      for (let i = 0; i < 40; i++) { const a = rnd() * TAU, u = 0.8 + rnd() * 3.4, w = (rnd() - 0.3) * 2.6; sparks.push({ x: o.x, y: 0, z: -o.y, vx: Math.cos(a) * u, vy: w, vz: Math.sin(a) * u, t: 0, l: 0.9 + rnd() * 1.1, s: 60 + rnd() * 70, c: i % 3 }); }
    }

    // ---------- The camera ----------
    const desk = () => (tall() ? { at: [0.35, RE + 1.4, 0], w: 3.9, h: 4.9, az: -14, el: 14, fov: 30 } : { at: [0.3, RE + 1.2, 0], w: 5.6, h: 3.1, az: -14, el: 13, fov: 30 });
    const wide = r => (tall() ? { at: [0, 0, 0.03 * r], w: 2.2 * r + 1.2, h: 2.5 * r + 2, az: -10, el: 62, fov: 34 } : flat() ? { at: [0, 0, 0.05 * r], w: 2.3 * r + 3, h: 1.36 * r + 1.6, az: -10, el: 36, fov: 34 } : { at: [0, -0.02 * r, 0.085 * r], w: 2.3 * r + 3, h: 1.37 * r + 2, az: -10, el: 37, fov: 34 });
    const cam = { ...desk() }; cam.at = [...cam.at];
    const look = real => {
      let g = S.place === 'desk' && !S.hop ? desk() : wide(L.stepId === 'bet' || S.phase === 'there' ? RING + 0.6 : clamp(S.top * 1.06, R0 + 0.6, RING + 0.6)); if (S.phase === 'there' || L.stepId === 'answer') { const k = smooth(0.8, 4, S.told); g.el = mix(g.el, tall() ? 72 : 52, S.phase === 'there' ? k : 0); g.h *= 1 + (tall() ? 0.05 : 0.22) * (S.phase === 'there' ? k : 0); S.spin = (S.spin || 0) + real; g.az += 26 * Math.sin(S.spin * 0.075); }
      const s = 1 - Math.exp(-real * (S.place === 'desk' ? 2 : 1.8)); for (let i = 0; i < 3; i++) cam.at[i] += (g.at[i] - cam.at[i]) * s; for (const k of ['w', 'h', 'az', 'el', 'fov']) cam[k] += (g[k] - cam[k]) * s;
    };
    const attitude = out => { const o = S.o, v = Math.hypot(o.vx, o.vy); p1.set(0, 1, 0); p2.set(o.vx / v, 0, -o.vy / v); p3.crossVectors(p1, p2); return out.setFromRotationMatrix(M4.makeBasis(p1, p2, p3)); }, onHead = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), PI);

    L.script([
      { id: 'sheet', say: 'An ion ship, on its head. Its blue wind is only a <b>whisper</b>: lay a sheet of paper on it!', enter: () => { L.show(layB); }, update: () => { if (L.st > 24 + 14 * S.laid) lay(); }, until: () => S.sunk > 2.4, hint: `Press the yellow button${touch ? '' : ' or the space bar'}, or tap the paper.`, after: 8 },
      { id: 'bet', enter: () => { L.show(layB, false); L.say(''); S.hop = 0.001; L.play('puff', 0.5, 0.8); L.wait(2.5).then(() => { if (L.stepId === 'bet') L.point('One sheet of paper: that is <b>all</b> it can push. How far out will it get? <b>Put your flag there!</b>', [{ id: 'no', label: 'It stays here', at: V(-R0, 0, 0) }, { id: 'bit', label: 'A little higher', at: V(-(R0 + 4.2) * Math.cos(0.5), 0, (R0 + 4.2) * Math.sin(0.5)) }, { id: 'peb', label: 'All the way to Pebble', at: () => p3.copy(pebble.position).setY(1) }]).then(id => { S.bet = id; }); }); }, until: () => !!S.bet },
      { id: 'first', say: '<b>Hold</b> the blue button, and it whispers: one sheet of paper, no more.', enter: () => { S.can = true; L.show(pushB); }, until: () => S.gain > 0 && S.since > 2.6, hint: `Hold the blue button${touch ? '' : ' or the space bar'}, and don’t let go.`, after: 7 },
      { id: 'rest', say: 'Now <b>let go</b>. Do you sink back?', until: () => S.kept > 3.4, hint: 'Take your finger off the button.', after: 4 },
      { id: 'out', enter: () => { S.cut = false; }, say: 'So push on, lap after lap! <b>Let go in the green ring</b>, where Pebble flies.', until: () => S.phase === 'there', hint: `Hold the button until you reach the <b>green ring</b>.`, after: 12 },
      { id: 'there', enter: () => L.judge('peb', 4), say: () => `A whisper, again and again, all the way to <b>Pebble</b>: ${Math.floor(S.lap + 0.02)} laps, and never more than a sheet of paper!`, until: () => S.told > 5.4 },
    ]);
    plain(L.set); L.rig.go(cam, 0); ship.fire(0, 0, 0); let last = '';
    return {
      S, lay, reset, there, pushB, cam, hold, ship, get light() { return light; },
      arrive() { S.wake = true; L.play('ignition', 0.12, 1.8); },
      free() { S.free = true; L.show([again, sheetS, pushB]); pushB.enable(true); },
      update(dt, t, real) {
        const o = S.o; let flying = S.place === 'orbit';
        // ----- On the table: paper on the wind -----
        if (S.place === 'desk' && !S.hop) {
          const [a, b] = sheets, h = Math.min(0.03, real); if (a.k) { const two = S.laid > 1, low = TOP + 0.07, aim = TOP + HOVER; for (let i = 0; i < 2; i++) { const q = h / 2; if (!two) a.v += ((aim - a.y) * 26 - a.v * 2.7) * q; else a.v += (-1.5 - a.v * 1.1) * q; a.y += a.v * q; } if (two && a.y < low) { if (!S.sunk) { S.sunk = 0.01; L.play('paper', 0.8, 0.7); L.play('miss', 0.4, 0.8); cry('Too heavy!', 'bad', 1.6, '22%', '30%', '17%'); L.say('One sheet, no more. That is its <b>whole push</b>!'); } a.y = low; a.v = 0; } if (S.sunk) S.sunk += real; const calm = S.sunk ? 0.12 : 1; a.m.position.set(0.07 * Math.sin(t * 2.3) * calm, a.y, 0.05 * Math.sin(t * 1.9) * calm); a.m.rotation.set((0.3 + 0.13 * Math.sin(t * 3.1)) * calm, 0.25 + 0.1 * Math.sin(t * 1.1) * calm, 0.12 * Math.sin(t * 3.7 + 1) * calm); a.bend += ((S.sunk ? 0.85 : 0.2 + 0.05 * Math.sin(t * 5)) - a.bend) * (1 - Math.exp(-real * 6)); }
          if (b.k) { b.y = a.y + 0.07; b.m.position.copy(a.m.position).setY(b.y); b.m.rotation.set(a.m.rotation.x * 0.9, a.m.rotation.y + 0.35, a.m.rotation.z * 0.9); b.bend = a.bend * 0.94; } for (const s of sheets) if (s.m.visible) curl(s, t, s.k ? (S.sunk ? 0.5 : 1) : 0.4);
          hold.position.set(0, table.position.y + (STAND + ship.h - cm) * DESK, 0); hold.quaternion.copy(onHead); hold.scale.setScalar(DESK);
        }
        // ----- Up and over into its path, the wings unfold -----
        S.size = (tall() ? 26 : flat() ? 34 : 46) / 1.9 * 2 * L.rig.dist * Math.tan(cam.fov / 2 * RAD) / innerHeight; if (S.hop && S.place === 'desk') {
          S.hop = Math.min(1, S.hop + real / 2.3); const e = smooth(0, 1, S.hop), y0 = table.position.y + (STAND + ship.h - cm) * DESK, a = e * PI / 2, r = mix(y0, R0, e) + 2.1 * Math.sin(e * PI); hold.position.set(-Math.sin(a) * r, Math.cos(a) * r, 0); hold.quaternion.copy(onHead).slerp(attitude(Q), smooth(0.05, 0.85, S.hop)); hold.scale.setScalar(mix(DESK, S.size, e)); S.open = mix(0.13, 0.5, smooth(0.45, 0.95, S.hop)); for (let i = 0; i < 2; i++) { const q = sheets[i], w = Math.min(1, S.hop * 2.3); q.m.visible = w < 1; q.m.position.x += (i ? 2.1 : -2.4) * real * (1 + 2 * w); q.m.position.y += (2.2 - 5 * w) * real; q.m.position.z += (i ? 0.6 : 1.4) * real; q.m.rotation.z += (i ? -3 : 3.6) * real; q.m.rotation.x += 2.2 * real; q.m.scale.setScalar(Math.max(0.01, 1 - w * w)); } if (S.hop > 0.45 && !S.servo) { S.servo = true; L.play('servo', 0.5, 1.1); } if (S.hop >= 1) { S.place = 'orbit'; flying = true; }
        }
        // ----- The flight -----
        const may = S.can && flying && (S.phase === 'wait' || S.phase === 'fly' || (S.free && S.phase === 'there')); if (may && !pushB.down && (L.stepId === 'first' || L.stepId === 'out') && S.off > 3) S.idle += real; if (pushB.down) { S.idle = 0; S.auto = false; } else if (S.dir > 0) S.cut = false; if (S.idle > 15 && !S.auto && !S.free) { S.auto = true; say('Watch: the computer does it for you.'); } if (L.stepId === 'rest') { S.auto = false; if (L.st > 7) S.cut = true; }
        const r0 = Math.hypot(o.x, o.y), want = may && (S.dir < 0 || (pushB.down && !S.cut) || (S.auto && r0 < RING - 0.3)), turned = Math.abs(S.turn - (S.dir < 0 ? 1 : 0)) < 0.12, on = want && turned;
        if (want && S.phase !== 'fly') { if (S.phase === 'there') { const v = Math.sqrt(GM / (S.r * 1000)); Object.assign(o, { x: Math.cos(S.a) * S.r, y: Math.sin(S.a) * S.r, vx: -Math.sin(S.a) * v, vy: Math.cos(S.a) * v }); S.dir = 1; S.coast = 9; } S.phase = 'fly'; S.told = 0; S.th = Math.atan2(o.y, o.x); } if (on && !S.on) meet(); if (on) { S.off = 0; S.on = 1; } else { S.off += real; if (S.on) { S.on = 0; S.coast = 0; } }
        const slow = 1 + 0.75 * smooth(RING - 2.6, RING - 1, r0), LT = mix(S.lap < 1 && !S.free ? 3 : 2.2, 2.7, smooth(R0, RING, r0)) * slow * (S.free ? clamp(Math.sqrt(S.n), 0.72, 1.3) : 1), rate = S.phase === 'fly' ? lapTime(r0) / (on ? LT : LT * 1.35) : S.phase === 'there' ? lapTime(RING) / 24 : 0; S.rate += (rate - S.rate) * (1 - Math.exp(-real * 5));
        if (S.phase === 'fly') { const T = dt * S.rate, n = Math.max(1, Math.ceil(T / 1.5)), h = T / n; for (let i = 0; i < n; i++) { const v = Math.hypot(o.vx, o.vy), a = on ? S.dir * PUSH * S.n / v : 0; fall(o, GM, h, a * o.vx, a * o.vy); const r = Math.hypot(o.x, o.y); if (!on) { const w = (o.x * o.vx + o.y * o.vy) / r, d = w * (1 - Math.exp(-h * 0.02)); o.vx -= o.x / r * d; o.vy -= o.y / r * d; } } S.t += T; }   /* engine off: the computer irons out the little oval that is left */
        if (S.phase === 'there') { S.told += real; const wp = TAU / lapTime(RING); S.a += wp * S.rate * dt; if (S.near) S.a += wrap(S.peb - 0.125 - S.a) * (1 - Math.exp(-real * 1.6)); S.r += (RING - S.r) * (1 - Math.exp(-real * 1.6)); const v = Math.sqrt(GM / (S.r * 1000)); Object.assign(o, { x: Math.cos(S.a) * S.r, y: Math.sin(S.a) * S.r, vx: -Math.sin(S.a) * v, vy: Math.cos(S.a) * v }); }
        const r = Math.hypot(o.x, o.y), th = Math.atan2(o.y, o.x), k = clamp((r - R0) / (RING - R0), 0, 1.1); if (S.phase === 'fly') { const d = wrap(th - S.th), l0 = Math.floor(S.lap); S.th = th; S.ang += d; S.lap = S.ang / TAU; if (!S.on) S.coast += d / TAU; if (Math.floor(S.lap) > l0) round(r); } if (S.since) S.since += real; S.top = Math.max(S.phase === 'wait' ? R0 : S.top, r);
        // Too far out: it turns round and pushes back
        if (S.phase === 'fly' && r > BAND[1] && S.dir > 0) { S.dir = -1; S.flips++; L.play('servo', 0.4, 1.3); say('A bit too far! The ship turns round and whispers <b>back</b>.'); if (S.flips > 1) S.cut = true; } if (S.dir < 0 && r < RING + 0.7) S.dir = 1; S.turn += clamp((S.dir < 0 ? 1 : 0) - S.turn, -real * 1.6, real * 1.6);
        if (S.phase === 'fly' && S.off > 0.28 && r > BAND[0] && r < BAND[1] && (L.stepId === 'out' || S.free)) there();
        // Words on the way
        if (L.stepId === 'rest') { if (S.off > 0.25 && !S.kept) { S.kept = 0.01; L.hinted = true; L.say('No! Out here <b>nothing brakes you</b>. What you have, you keep.'); L.play('checkpoint', 0.35); } if (S.kept) S.kept += real; }
        if (L.stepId === 'out' && S.phase === 'fly') { if (on) { L.hinted = true; S.pushed = true; } const w = r > RING - 3.6 ? 3 : r > R0 + 3 ? 2 : 1; if (w > (S.word || 1) && S.flips === 0) { S.word = w; L.say(w === 2 ? 'Look, the laps <b>open up</b>! Far out the Earth pulls less.' : 'Nearly there… <b>let go</b> in the green ring!'); } if (S.pushed && S.off > 1.2 && S.off < 9 && !S.early && r < BAND[0]) { S.early = true; L.say('You stay where you are. Pebble flies <b>further out</b>!'); } if (on) S.early = false; }

        // ----- What one sees -----
        S.pow += ((S.place === 'desk' ? (S.wake && !S.hop ? 1 : 0) : on ? 1 : 0) - S.pow) * (1 - Math.exp(-real * 9)); ship.fire(S.pow < 0.02 ? 0 : S.pow, 0, t); for (const f of ship.items[0].flames) f.group.scale.y = S.place === 'desk' && sheets[0].k ? clamp((sheets[0].y - TOP) / 3.4, 0.02, 1) : 1; L.loop('ion', 0.55 * S.pow, S.place === 'desk' ? 1 : 0.9 + 0.35 * k, 0.12);
        if (flying) { hold.position.set(o.x, 0, -o.y); attitude(hold.quaternion); if (S.turn > 0) hold.quaternion.multiply(Q.setFromAxisAngle(p1.set(1, 0, 0), PI * smooth(0, 1, S.turn))); hold.scale.setScalar(S.size); }
        const sun = p1.copy(L.G.world.sunDir).transformDirection(L.G.inv).applyQuaternion(Q.copy(hold.quaternion).invert()), tilt = S.place === 'desk' && !S.hop ? 0 : Math.atan2(-sun.y, sun.z); S.tilt = (S.tilt || 0) + wrap(tilt - (S.tilt || 0)) * (1 - Math.exp(-real * 5)); for (const w of wings) { w.quaternion.copy(w.userData.was).multiply(Q.setFromAxisAngle(p2.set(1, 0, 0), S.tilt)); w.scale.x = S.open; }
        blow(real, t); hold.updateMatrix();
        // The path: light where it pushed, a faint line for the first lap of rest
        if (S.phase === 'fly') { const s = on ? 1 : S.coast < 1 ? 0.2 : 0; if (s) { if (S.gap) { light.add(S.gx, 0, S.gz, S.gl, k, 0); light.add(o.x, 0, -o.y, S.lap, k, 0); S.gap = false; } light.add(o.x, 0, -o.y, S.lap, k, s); S.gx = o.x; S.gz = -o.y; S.gl = S.lap + 0.0081; } else S.gap = true; } light.u.uT.value = t; light.u.uHot.value += ((on ? 1 : 0) - light.u.uHot.value) * (1 - Math.exp(-real * 6)); S.flash = Math.max(0, (S.flash || 0) - real * 0.8); light.u.uFlash.value = S.flash; if (old) { S.fade += (0.3 - S.fade) * (1 - Math.exp(-real * 2)); old.u.uA.value = S.fade; }
        const show = S.place === 'orbit' && S.phase !== 'there' ? (on ? 0.25 : 0.6) : 0; now.alpha += (show - now.alpha) * (1 - Math.exp(-real * 5)); if (now.alpha > 0.01) { const p = pathOf(o, GM); now.n = 121; for (let i = 0; i < 121; i++) { const q = p.at(th + i / 120 * TAU); now.put(i, q[0], 0, -q[1]); } for (let i = 0; i < 121; i++) now.aim(i); now.sync(); }
        // Pebble and its ring
        const seen = S.place === 'orbit' || S.hop > 0.5 ? 1 : 0; S.band += (seen - S.band) * (1 - Math.exp(-real * 3)); const inside = S.phase === 'there' || (r > BAND[0] && r < BAND[1]) ? 1 : 0; S.glow += (inside - S.glow) * (1 - Math.exp(-real * 7)); band.visible = S.band > 0.02; band.material.opacity = S.band * (0.09 + 0.2 * S.glow); rail.alpha = S.band * (0.5 + 0.5 * S.glow); const turnBy = clamp(S.pebTo, -real * 0.3, real * 0.3); S.pebTo -= turnBy; S.peb += turnBy + TAU / lapTime(RING) * (S.phase === 'wait' ? (S.place === 'orbit' ? 14 : 0) : S.rate) * dt; pebble.visible = S.band > 0.02; pebble.position.set(Math.cos(S.peb) * RING, 0, -Math.sin(S.peb) * RING); pebble.rotation.set(0.4, t * 0.5, 0.2); pebble.scale.setScalar(Math.max(0.01, 1.9 * S.band));
        const ps = L.G.screen(p2.copy(pebble.position).setY(1)); if (S.band > 0.6 && S.phase !== 'there' && !L.spots && !(S.bet === 'peb' && L.tags.has('flag')) && ps.x > 42 && ps.x < innerWidth - 42 && ps.y > (tall() ? 128 : 70) && ps.y < innerHeight - 90) L.tag('peb', 'Pebble', () => p2.copy(pebble.position).setY(1), { side: 't', col: '#9be88a', gap: 6 }).e.lastChild.style.display = 'none'; else L.untag('peb'); if (S.gain && S.since < 2.8 && L.stepId === 'first') L.tag('gain', `+${far(S.gain)}<small>in one lap</small>`, () => p2.set(-r0 * 0 - S.gr + S.gain / 2, 0, 0), { side: tall() ? 't' : 'l', col: '#ffd35c', gap: 16 }); else L.untag('gain');
        let c = 0; for (const b of beads) { b.t += real; dots.set(c++, b.x, 0, b.z, 95 * (1 + 1.6 * Math.exp(-b.t * 5)) * cam.w / 30, 0, 0, 0, 1, 0.86, 0.45, 1, 0.6); } dots.count = c; dots.sync();
        c = 0; if (light.n > 4) for (const w of twinkle) { const i = Math.floor(w.u * (light.n - 2)), s = Math.max(0, Math.sin(t * w.s + w.f)) ** 7; if (s < 0.02 || light.I[i * 6 + 2] < 0.9) continue; light.at(i, p2); stars.set(c++, p2.x + w.x, 0, p2.z + w.z, 62 * w.k * cam.w / 30, 0, 0, 0, 0.85, 0.95, 1, 0.9 * s, 1); } for (const s of sparks) { s.t += real; const q = 1 - s.t / s.l; if (q <= 0 || c >= 190) continue; s.x += s.vx * real; s.y += s.vy * real; s.z += s.vz * real; stars.set(c++, s.x, s.y, s.z, s.s, 0, 0, 0, s.c ? 1 : 0.6, 0.95, s.c > 1 ? 0.55 : 0.8, q, 1); } stars.count = c; stars.sync(); if (sparks.length && sparks[0].t > 3) sparks.length = 0;
        // Numbers and camera
        const s = S.place === 'orbit' && S.lap > 0.02 ? `${Math.floor(S.lap + 0.02)} <small>${Math.floor(S.lap + 0.02) === 1 ? 'lap' : 'laps'}</small> &nbsp;${(S.t / DAY).toFixed(1)} <small>days</small>` : ''; if (s !== last) { last = s; L.score(s || null); } look(real); besideCard(L);
      },
      dispose() { light.end(); old?.end(); ship.dispose(); tex.dispose(); if (rock) pebble.remove(rock); },
    };
    // Once round: a bead of light, a note, and how much higher it is than a lap before.
    function round(r) {
      const n = Math.floor(S.lap), up = r - (S.was ?? R0); S.was = r; if (up < 0.12) return; const x = S.o.x, z = -S.o.y; beads.push({ x, z, t: 0 }); L.chime(SCALE[Math.min(SCALE.length - 1, beads.length - 1)], 0.2, 1.8); if (L.stepId === 'first' && !S.gain) { S.gain = up; S.gr = r; S.since = 0.01; L.say(`Once round, and only <b>${far(up)}</b> higher.`); cry('That’s all?', 'small', 1.8, '12%', '30%'); } else L.pop(`+${far(up)}`, p2.set(tall() ? x * 0.8 : x, 0.5, z)); L.play('tick', 0.2, 1 + 0.04 * n);
    }
    // The wind of the engine: specks of blue light. Where a sheet of paper lies in the way they turn aside.
    function blow(real, t) {
      const table0 = S.place === 'desk', len = table0 ? 4.6 : 7, stop = table0 && sheets[0].k ? sheets[0].y - TOP - 0.05 : 99, half = 0.62; hold.updateMatrix(); let c = 0; const born = S.pow * (table0 ? 190 : 230) * real; S.born = Math.min(60, (S.born || 0) + born);
      for (const b of ions) {
        if (b.d < 0) { if (S.born < 1) continue; S.born--; const a = rnd() * TAU, q = 0.27 * Math.sqrt(rnd()); Object.assign(b, { d: rnd() * 0.25, x: Math.cos(a) * q, z: Math.sin(a) * q, vx: Math.cos(a) * q * 0.55, vz: Math.sin(a) * q * 0.55, vd: 4.6 + rnd() * 1.4, bent: false, s: 0.7 + rnd() * 0.6, l: 0 }); }
        b.d += b.vd * real; b.x += b.vx * real; b.z += b.vz * real; if (!b.bent && b.d > stop && Math.abs(b.x) < half && Math.abs(b.z) < 0.86) { b.bent = true; b.d = stop - 0.03; const a = Math.atan2(b.z, b.x) + (rnd() - 0.5) * 0.7, u = 2.6 + rnd() * 1.6; b.vx = Math.cos(a) * u; b.vz = Math.sin(a) * u; b.vd = -0.15 - rnd() * 0.7; } if (b.bent) b.l += real; const far1 = b.bent ? 1 - b.l / 0.5 : 1 - b.d / len; if (far1 <= 0) { b.d = -1; continue; }
        const e = b.bent ? far1 * 0.8 : Math.min(1, far1 * 1.6) * Math.min(1, b.d * 7 + 0.2), h = b.bent ? 0.5 : b.d / len; p1.set(b.x, -cm - b.d, b.z).applyMatrix4(hold.matrix); p2.set(b.vx, -b.vd, b.vz).applyQuaternion(hold.quaternion).multiplyScalar(hold.scale.x); wind.set(c++, p1.x, p1.y, p1.z, 27 * b.s * hold.scale.x, p2.x, p2.y, p2.z, mix(0.40, 0.14, h), mix(0.78, 0.42, h), 1, 0.6 * e, 0.6);
      }
      wind.count = c; wind.sync();
    }
  },
};
