// What "Hello, Mum!" shows (game/trips/bcn.js): Mum in her red coat on the quay before the Tower, with her face over her so that one finds her from the air, more and more people who stop and look up,
// two bands of coloured smoke from the wing tips (a roll winds them round each other, a loop draws a circle), the camera that steps aside for the tricks, four signs for what he has shown, and the hug beside the strip.
import * as THREE from 'three';
import { LONDON, R, WATER, clamp, heightDir, smooth, topOf } from '../../game/trips/trip.js';
import { STAND, besides } from '../../game/planeFlight.js';
import { MUM, TRICKS, spotIn } from '../../game/trips/bcn.js';
import { faceOf } from '../../story/people.js';
import { figure } from '../airfield.js';
import { Streak } from '../jetView.js';
import { fix, frame, mesh } from '../missionStage.js';
import { mats, rng, slab } from '../toy.js';

const $ = id => document.getElementById(id), V = a => new THREE.Vector3(a[0], a[1], a[2]), V2 = ([x, y]) => new THREE.Vector2(x, y), BIG = 1.45, RED = '#d8322b', HAIR = '#4a2c22';   // people are drawn a little bigger than houses, or nobody would see them from the air
const COATS = ['#3f6f9a', '#e0a22b', '#5b8f5a', '#f3efe2', '#6a4f86', '#c0603f', '#4f8a6a', '#8f5a8a'], HAIRS = ['#d9d4c8', '#2b1d18', '#8a4a24', '#4a2c22', '#6b5a4a'], SKINS = ['#f0c39c', '#c98f64', '#a8704a', '#f0c39c'];
const WALL = [[-80, -66], [-52, -79], [-24, -85], [4, -89], [30, -94]];   // the edge of the quay: v, u
const edge = v => { const i = Math.max(1, WALL.findIndex(q => q[0] >= v)), a = WALL[i - 1], b = WALL[i]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); };
const waved = color => { const k = mesh(slab([[-0.05, 0], [1.15, 0.1], [1.05, 0.9], [-0.05, 0.8]].map(V2), 0.05, color, 0.01), mats.toy); k.position.set(0, 0.55, 0); k.rotation.y = Math.PI / 2; return k; };   // the cloth in a raised hand
const heartShape = () => { const s = new THREE.Shape(); s.moveTo(0, -0.5); s.bezierCurveTo(-0.95, 0.1, -0.45, 0.75, 0, 0.25); s.bezierCurveTo(0.45, 0.75, 0.95, 0.1, 0, -0.5); return s; };

const SIGN = {   // the four signs over the picture
  hello: '<path d="M4 20 28 12"/><circle cx="16" cy="16" r="3.4"/><path d="M5 11q-2 3-1 6M27 21q2-3 1-6"/>', roll: '<path d="M3 16h26"/><path d="M8 16c0-9 6-9 6 0s6 9 6 0 5-8 6-1"/>',
  loop: '<path d="M4 26h11a10 10 0 1 0-9-9"/><path d="m2 13 4 5 5-4"/>', bridge: '<path d="M8 27V9l3-4 3 4v18M18 27V9l3-4 3 4v18M14 12h4M3 22l5-3M29 22l-5-3"/>',
};
const NAMES = { hello: 'Hello!', roll: 'A roll', loop: 'A loop', bridge: 'Tower Bridge' };

export function dress(m, { trip, play }) {
  const dom = {}, r = rng(5), shown = {}; let smoke = null;
  const el = () => {
    if (!dom.rock) {
      const add = html => { const d = document.createElement('div'); d.innerHTML = html; const e = d.firstElementChild; $('hud').append(e); return e; };
      dom.rock = add('<div class="bc-rock" hidden><i></i><i></i><i></i><i></i></div>'); dom.show = add(`<div class="bc-show" hidden>${TRICKS.map(k => `<i title="${NAMES[k]}"><svg viewBox="0 0 32 32">${SIGN[k]}</svg><b></b></i>`).join('')}</div>`);
    }
    return dom;
  };
  const set = (e, k, v, f) => { if (shown[k] !== v) { shown[k] = v; f(e, v); } };
  // What he has shown, what is asked for now and how far round he is.
  function signs() {
    el(); const on = m.phase === 'air' && !m.over && !m.busy, S = m.stunt; set(dom.show, 'on', on && !m.rocking, (e, v) => { e.hidden = !v; }); if (!on) return;
    TRICKS.forEach((k, i) => {
      const e = dom.show.children[i], d = m.done[k], now = m.stage === k, n = d ?? (now ? S.rounds : 0); set(e, 'c' + i, `${d ? 'on' : d === 0 ? 'no' : now ? 'now' : ''}`, (e, v) => { e.className = v; }); set(e, 'n' + i, n > 1 ? `×${n}` : '', (e, v) => { e.querySelector('b').textContent = v; });
      set(e, 'k' + i, now && d == null ? Math.round((S.rounds ? 1 : m.part) * 50) / 50 : 0, (e, v) => e.style.setProperty('--k', v));
    });
  }

  // ---------- The quay ----------
  function quay(G) {
    const g = new THREE.Group(); G.add(g); const out = LONDON.right, top = (u, v) => { const d = spotIn(u, v); return [d, Math.max(WATER, heightDir(d[0], d[1], d[2])) + 0.12]; };
    const stand = (u, v, coat, hair, skin, cloth, size = BIG) => { const [d, h] = top(u, v), o = new THREE.Group(), f = figure(coat, hair, skin); fix(o, frame(d, out, h)); g.add(o); f.scale.setScalar(size); f.arm.add(waved(cloth)); o.add(f); return { o, f }; };
    const mum = stand(MUM.u, MUM.v, RED, HAIR, undefined, '#ffd23f', 1.75), [dm, hm] = top(MUM.u, MUM.v), foot = V(dm).multiplyScalar(R + hm), up = V(dm);
    // Who else is there: a few at first, and after each trick some more.
    const fans = Array.from({ length: 26 }, (_, i) => { const side = i % 2 ? 1 : -1, v = clamp(-52 + side * (4 + Math.floor(i / 2) * 4.6 + r() * 1.6), -78, 28), u = edge(v) + 2.6 + r() * 2.4, a = stand(u, v, COATS[i % 8], HAIRS[i % 5], SKINS[i % 4], ['#ffd23f', '#57b45f', '#f08a3c', '#3f8fd0', '#fff6e6'][i % 5]); a.o.visible = false; return { ...a, wait: 0.2 + r() * 1.6, p: r() * 6, from: i < 5 ? 0 : 1 + Math.floor((i - 5) / 5.4) }; });
    // Her face over her: a round picture with a point, the same size wherever one looks from.
    const c = document.createElement('canvas'); c.width = 256; c.height = 300; const map = new THREE.CanvasTexture(c), face = new Image(); map.colorSpace = THREE.SRGBColorSpace;
    const draw = () => { const q = c.getContext('2d'); q.clearRect(0, 0, 256, 300); q.fillStyle = RED; q.beginPath(); q.moveTo(92, 226); q.lineTo(128, 296); q.lineTo(164, 226); q.fill(); q.beginPath(); q.arc(128, 124, 120, 0, 7); q.fill(); q.fillStyle = '#fffaf0'; q.beginPath(); q.arc(128, 124, 108, 0, 7); q.fill(); if (face.complete && face.naturalWidth) { q.save(); q.beginPath(); q.arc(128, 124, 101, 0, 7); q.clip(); q.drawImage(face, 27, 23, 202, 202); q.restore(); } map.needsUpdate = true; };
    face.onload = draw; face.src = faceOf('emi'); draw(); const pinMat = new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }); pinMat.userData.ink = 0;
    const pin = new THREE.Mesh(new THREE.PlaneGeometry(1, 300 / 256).translate(0, 150 / 256, 0), pinMat); pin.renderOrder = 6; pin.frustumCulled = false; g.add(pin);
    const hs = heartShape(), hearts = Array.from({ length: 7 }, (_, i) => { const h = mesh(slab(hs, 0.12, ['#e2453c', '#f08a6c', RED][i % 3], 0.04), mats.toy, false); h.visible = false; g.add(h); return h; }), side = new THREE.Vector3();
    return { group: g, at: foot.clone(), far: 6000, state: () => 'open', step(dt, t, plane, camera) {
      const since = m.t - m.cheerAt, glad = since >= 0 && since < 7, gone = m.stage === 'home' || m.busy || m.over && !m.fail, looks = m.stage !== 'hello' || m.rocking || m.swings.length, tricks = Object.values(m.done).filter(Boolean).length;
      mum.o.visible = !gone; mum.f.position.y = glad ? Math.abs(Math.sin(t * 6.4)) * 0.5 : 0; mum.f.arm.rotation.x = looks ? Math.sin(t * (glad ? 10 : 6)) * 0.6 - 0.1 : -2.7;
      for (const f of fans) { const here = tricks > f.from || tricks === f.from && since > f.wait || !f.from; f.o.visible = here; if (!here) continue; const on = glad && since > f.wait * 0.5; f.f.position.y = on ? Math.abs(Math.sin(t * 5.4 + f.p)) * 0.34 : 0; f.f.arm.rotation.x = on ? Math.sin(t * 8.5 + f.p) * 0.6 - 0.1 : -2.7 + 0.1 * Math.sin(t + f.p); }
      const far = camera.position.distanceTo(foot), wide = far * 2 * Math.tan(camera.fov * Math.PI / 360), size = clamp(wide * 0.105, 4.5, 90) * (glad && since < 0.5 ? 1 + 0.35 * Math.sin(since * Math.PI * 2) : 1); pin.visible = !gone && m.phase === 'air' && far < 2600;
      if (pin.visible) { pin.scale.setScalar(size); pin.position.copy(foot).addScaledVector(up, 3.6 + size * 0.06 + (glad ? Math.abs(Math.sin(t * 6.4)) * 0.8 : 0)); pin.quaternion.copy(camera.quaternion); }
      side.setFromMatrixColumn(camera.matrixWorld, 0); hearts.forEach((h, i) => { const q = since < 0 || since > 4.5 ? -1 : since / 2.2 - i / 7, k = q % 1; h.visible = pin.visible && q > 0 && q < 1.8; if (h.visible) { h.position.copy(foot).addScaledVector(up, 3.6 + size * (1.1 + k * 0.9)).addScaledVector(side, size * (Math.sin(i * 2.4) * 0.62 + Math.sin(k * 5 + i) * 0.08)); h.scale.setScalar(size * 0.2 * Math.sin(Math.PI * Math.min(1, k * 1.05))); h.quaternion.copy(camera.quaternion); } });
      signs();
    } };
  }

  // ---------- Coloured smoke from the wing tips ----------
  function bands(G) {
    const make = color => { const s = new Streak(620, { life: 30, gap: 2.6, wide: [0.34, 2.3], wait: 0.05, fade: 0.45 }); s.tint = new THREE.Color(color); G.add(s.mesh); return s; }, two = [make('#ff5a3c'), make('#ffd84a')], v = new THREE.Vector3(); let k = 0; smoke = () => two.forEach(s => { s.pts.length = 0; });
    return { state: () => 'open', reset: () => smoke(), step(dt, t, plane) {
      const b = window.__game?.pv?.group; if (!b || !dt) return; const S = m.stage, on = m.phase === 'air' && !m.over && (S === 'bridge' || S === 'roll' || S === 'loop' || m.ben); m.noTrail = on; k += clamp((on ? 1 : 0) - k, -dt * 2, dt * 2); if (m.phase !== 'air' && two[0].pts.length) smoke(); v.set(plane.v.x, plane.v.y, plane.v.z);
      two.forEach((s, i) => s.step(dt, b.position, b.quaternion, v, [-0.7, 0.32, i ? 4.5 : -4.5], k * 0.95, 1));
    } };
  }

  // ---------- Beside the strip: Mum has run all the way, and Tomi climbs out ----------
  function hug() {
    const F = this.fields.lon, st = LONDON, g = new THREE.Group(); F.group.add(g); const mum = figure(RED, HAIR), tomi = figure('#5f8a4a', '#2b1d18'), s = heartShape(); g.add(mum, tomi);
    const hearts = Array.from({ length: 9 }, (_, i) => { const h = mesh(slab(s, 0.12, ['#e2453c', '#f08a6c', RED][i % 3], 0.04), mats.toy, false); h.visible = false; g.add(h); return h; });
    const A = [st.s0 + STAND + 2.7, besides(st) - 3.5], AX = [0.66, 0.75], YAW = Math.atan2(-AX[1], AX[0]);   // the two stand across the view of the camera (view/chase.js, 'visit')
    const X = new THREE.Matrix4(), W = new THREE.Quaternion(), set = (o, x, y, w, yaw, size, lean = 0) => { X.copy(F.lay(x, y, w, yaw)); X.decompose(o.position, o.quaternion, o.scale); o.scale.setScalar(size); if (lean) o.rotateZ(lean); };
    return { group: g, at: F.at, far: 900, state: () => 'open', step(dt, t, plane, camera) {
      const k = m.cameT == null || !(m.busy || m.over && !m.fail) ? -1 : m.t - m.cameT, h = m.hugT == null ? -1 : m.t - m.hugT; g.visible = k >= 0; if (!g.visible) return;
      const run = smooth(0, 1.9, k), out = smooth(0.2, 1.1, k), u = h < 0 ? 0 : smooth(0, 0.55, h), gap = 2.7 * (1 - u) + 0.62 * u, hop = run < 1 ? Math.abs(Math.sin(t * 10)) * 0.22 : h >= 0 ? Math.abs(Math.sin(h * 5)) * 0.1 * Math.max(0, 1 - h / 3) : Math.abs(Math.sin(t * 5)) * 0.08;
      set(mum, A[0] - AX[0] * gap / 2 - (1 - run) * 5.6, hop, A[1] - AX[1] * gap / 2 - (1 - run) * 7.4, YAW, 1.25, -0.16 * u); set(tomi, A[0] + AX[0] * gap / 2 - (1 - out) * 3, Math.sin(out * Math.PI) * 0.7 + hop * 0.6, A[1] + AX[1] * gap / 2 + (1 - out) * 2, YAW + Math.PI, 1.02, -0.16 * u); mum.arm.rotation.x = h >= 0 ? 0.9 : Math.sin(t * 9) * 0.6; tomi.arm.rotation.x = h >= 0 ? 0.9 : Math.sin(t * 8) * 0.5;
      F.group.getWorldQuaternion(W).invert().multiply(camera.quaternion); hearts.forEach((o, i) => { const q = h < 0.4 ? -1 : (h - 0.4) / 2.6 - i / 9, c = q % 1; o.visible = q > 0 && h < 9; if (o.visible) { set(o, A[0] + Math.sin(i * 2.4 + c * 3) * 0.9, 2.4 + c * 3.4, A[1] + Math.cos(i * 1.7) * 0.4, 0, 0.55 * Math.sin(Math.PI * Math.min(1, c * 1.05))); o.quaternion.copy(W); } });
    } };
  }

  trip(m, { goods: [], extras: [quay, bands, hug] }); m.clouds = -0.15;

  // ---------- The camera steps aside for a trick (easy flying only: who flies with the stick has to look ahead) ----------
  // roll: beside her, flying along · loop: from one place, so that the whole circle fits in. Always on the side away from Mum, so that the city lies behind.
  let glide = 0, spot = null; const v = m.view, eye = new THREE.Vector3(), look = new THREE.Vector3(), seen = new THREE.Vector3(), s = new THREE.Vector3(), f = new THREE.Vector3(), up = new THREE.Vector3(), to = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  v.eye = (x, camera, dt, P) => {
    const want = m.mode === 'easy' && m.going && m.from && !m.over ? 1 : 0, chase = window.__game.cam, b = window.__game.pv.group; if (!want && !glide || m.over) { glide = 0; spot = null; return false; }
    if (want && spot?.of !== m.from) { const o = m.from; up.set(...o.up); f.set(...o.f).addScaledVector(up, -f.dot(up)).normalize(); s.crossVectors(f, up); if (s.dot(to.set(...MUM.dir).multiplyScalar(R).sub(V(o.p))) > 0) s.negate(); spot = { of: o, p: V(o.p), f: f.clone(), s: s.clone(), up: up.clone(), kind: m.stage, new: !glide }; }
    glide = clamp(glide + (want ? dt / 0.7 : -dt / 0.9), 0, 1); const k = glide * glide * (3 - 2 * glide), O = spot, d = 1 - Math.exp(-dt * 5);
    if (O.kind === 'roll') { eye.copy(b.position).addScaledVector(O.s, 25).addScaledVector(O.f, -13).addScaledVector(O.up, 5); look.copy(b.position).addScaledVector(O.f, 7); }
    else { eye.copy(O.p).addScaledVector(O.s, 168).addScaledVector(O.f, 26).addScaledVector(O.up, 66); look.copy(O.p).addScaledVector(O.f, 26).addScaledVector(O.up, 55).lerp(b.position, 0.3); }
    const n = eye.length(), g = Math.max(WATER, heightDir(eye.x / n, eye.y / n, eye.z / n)); if (n < R + g + 14) eye.multiplyScalar((R + g + 14) / n);
    if (O.new) { seen.copy(eye); O.new = false; } else if (O.kind === 'loop') seen.lerp(eye, d); else seen.copy(eye);
    M.lookAt(seen, look, O.up); Q.setFromRotationMatrix(M); chase.toward = null; chase.update(dt, P); camera.position.lerp(seen, k); camera.quaternion.slerp(Q, k); camera.up.copy(O.up); if (k >= 1) chase.ready = false; return 'keep';
  };
  const hide = v.hide.bind(v); v.hide = x => { hide(x); smoke?.(); glide = 0; if (dom.rock) { dom.rock.hidden = dom.show.hidden = true; shown.on = false; } };
  m.on((type, d) => {
    if (type === 'start') { el().rock.hidden = true; smoke?.(); }
    if (type === 'rock') { el(); dom.rock.hidden = d < 0; if (d < 0) return; const first = m.swings[0] || 1; [...dom.rock.children].forEach((e, i) => { e.className = (first * (i % 2 ? -1 : 1) > 0 ? 'l' : 'r') + (i < d ? ' on' : i === d ? ' next' : ''); }); if (d) play('hoop', 0.45, 0.85 + d * 0.13); }
    if (type === 'round') play('hoop', 0.7, 1 + d.n * 0.16);
    if (type === 'trick') { if (d.kind === 'hello') el().rock.hidden = true; if (d.n) { play('checkpoint', 0.55); play('cheer', 0.35 + 0.12 * TRICKS.indexOf(d.kind)); } } if (type === 'early') play('tick', 0.5, 0.8); if (type === 'hug') { play('win', 0.6); play('cheer', 0.35); } if (type === 'fail') el().rock.hidden = true;
  });
}
