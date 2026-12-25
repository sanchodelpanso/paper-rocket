// What "Northern Lights" shows (game/trips/aurora.js): lighthouses that blink, the strip with the rhythm on the note, the lights over Tromsø, and the camera on its tripod.
import { tr } from '../../story/lang.js';
import * as THREE from 'three';
import { R, WATER, TROMSO, STAND, besides, clamp, geoOfDir, heightDir, smooth, topOf } from '../../game/trips/trip.js';
import { BEAT, LIGHTS, NEED, lightAt, lit } from '../../game/trips/aurora.js';
import { frame, fix, glows, mesh, sweep } from '../missionStage.js';
import { merge, prep, mats } from '../toy.js';
import { paintUniforms } from '../../anime/glsl.js';
import { Sound } from '../../platform/audio.js';
import { faceOf } from '../../story/people.js';
import { curtains, shine } from './lights.js';
import { Film } from './film.js';

const $ = id => document.getElementById(id), V = a => new THREE.Vector3(a[0], a[1], a[2]), UP = new THREE.Vector3(0, 1, 0);
// The curtains: where each hangs, seen from the strip (metres along it, metres to its right).
const HANG = [
  { pts: [[-1500, 640], [-900, 760], [-300, 560], [150, 760], [700, 620], [1300, 860]], foot: 330, tall: 520, gain: 1.0 },
  { pts: [[-900, 260], [-420, 420], [80, 250], [520, 430], [1000, 300]], foot: 420, tall: 560, gain: 0.62 },
  { pts: [[1000, -900], [820, -420], [980, 40], [760, 460], [960, 900]], foot: 330, tall: 540, gain: 0.95 },
  { pts: [[-1200, -620], [-500, -470], [100, -680], [800, -520]], foot: 360, tall: 520, gain: 0.8 },
];

export function dress(m, { trip, play, models }) {
  const film = new Film(), dom = {}; let sky = 0, stood = null, wobble = 0, fov = 0, beatI = -1, base = null;

  // ---------- In the world ----------
  trip(m, { goods: [], extras: [G => LIGHTS.map(L => {   // a lighthouse on its rock
    const [lat, lon] = geoOfDir(...L.at), ground = Math.max(WATER, heightDir(...L.at)), g = new THREE.Group(), K = models.light_stripes || models.lighthouse, H = K === models.light_stripes ? 21.5 : 20, S = 1.25; fix(g, frame(L.at, V(L.at).cross(V([0.3, 0.5, 0.8])).normalize().toArray(), ground)); G.add(g);
    const rocks = []; for (let i = 0; i < 11; i++) { const a = i * 2.4, r = i ? 5 + (i % 4) * 2.3 : 0, s = i ? 3.4 + (i % 3) * 1.5 : 9; rocks.push(prep(new THREE.DodecahedronGeometry(s, 0).scale(1.25, i ? 0.62 : 0.34, 1).rotateY(a).translate(Math.cos(a) * r, i ? -0.4 : 0.2, Math.sin(a) * r), i % 3 ? '#565f73' : '#6b7488')); if (i % 2) rocks.push(prep(new THREE.DodecahedronGeometry(s * 0.72, 0).scale(1.2, 0.36, 1).rotateY(a).translate(Math.cos(a) * r, s * 0.34, Math.sin(a) * r), '#eef4fb')); }
    g.add(mesh(merge(rocks), mats.toy)); if (K) { const b = mesh(K.geo, K.mat); b.scale.setScalar(S); b.position.y = 2.6; b.rotation.y = L.j * 1.3; g.add(b); }
    const top = 2.6 + H * S, lamp = V(L.at).multiplyScalar(R + ground + top), foot = V(L.at).multiplyScalar(R + WATER + 0.4), flash = glows([{ p: lamp.toArray(), size: 40, color: '#ffe6ac', gain: 1.5, from: 0 }, { p: lamp.toArray(), size: 13, color: '#fffbe8', gain: 1.6, from: 0 }, { p: foot.toArray(), size: 90, color: '#ffd68a', kind: 1, gain: 0.7, from: 0 }, { p: foot.toArray(), size: 7, color: '#ffdf9a', kind: 2, gain: 1.2, from: 0 }]);
    G.add(flash); const beams = [0, 1].map(k => { const b = sweep(150); b.position.y = top; b.rotation.y = k * Math.PI; g.add(b); return b; }); let on = 0;
    return { group: g, at: V(L.at).multiplyScalar(R + 20), far: 4200, state: () => 'open', step(dt, t, plane, camera, m2, d) { const want = lit(L, t) ? 1 : 0; on += (want - on) * (1 - Math.exp(-dt * (want ? 26 : 15))); flash.visible = on > 0.02; flash.set(on); beams.forEach((b, k) => { b.visible = on > 0.02 && d < 2600; b.rotation.y = k * Math.PI + t * 0.22 + L.j; b.material.uniforms.uOn.value = on * 1.5; }); } };
  }), G => {   // the northern lights
    const c = curtains(G, TROMSO.at, TROMSO.along, HANG), s = shine(G, TROMSO.at, TROMSO.along), tint = new THREE.Vector3();
    return { group: c.mesh, at: V(TROMSO.at).multiplyScalar(R + 300), far: 9000, state: () => 'open', step(dt, t, plane, camera) {
      sky += clamp(m.sky - sky, -dt, dt * 0.5); const eye = m.shot && !m.shot.open ? 0.8 : 1; c.set(sky * 1.25 * eye, t); s.set(sky, t);
      // and what they do to the night: snow, houses and the plane get some of the green (painted look)
      if (!base) base = { key: paintUniforms.uKeyNight.value.clone(), shade: paintUniforms.uShadeNight.value.clone() }; const k = sky * (0.85 + 0.15 * Math.sin(t * 0.7) * Math.sin(t * 0.31)); paintUniforms.uKeyNight.value.copy(base.key).add(tint.set(0.02, 0.17, 0.05).multiplyScalar(k)); paintUniforms.uShadeNight.value.copy(base.shade).add(tint.set(0.0, 0.075, 0.015).multiplyScalar(k));
    } };
  }] });
  m.clouds = -0.75;

  // ---------- On the screen ----------
  const el = (html, to) => { const d = document.createElement('div'); d.innerHTML = html; const e = d.firstElementChild; to.append(e); return e; };
  const make = () => {
    if (dom.beat) return; dom.beat = el('<div class="au-beat" hidden></div>', $('hud')); dom.root = el(`<div class="au" hidden><i></i><i></i><i></i><i></i><b class="au-film"></b><span class="au-name">${tr({ es: 'Tromsø, 21 de diciembre', en: 'Tromsø, 21 December' })}</span><button class="au-ring" hidden tabindex="-1"><img src="${faceOf('alma')}" alt="" draggable="false"><b>Alma<small>${tr({ es: 'te está llamando …', en: 'is calling …' })}</small></b><span>${tr({ es: 'Atender', en: 'Answer' })}</span></button></div>`, document.body); dom.ring = dom.root.querySelector('.au-ring');
    dom.ring.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); play('click', 0.6); m.pickUp(); });
  };
  const beat = r => { make(); beatI = -1; dom.beat.hidden = !r; if (r) dom.beat.innerHTML = [...r].map(c => `<i class="${c === '-' ? 'long' : 'short'}"></i>`).join(''); };
  // Holding the button: Space, a finger or the mouse on it. Everything else that moves shakes the camera.
  let finger = null, from = null; const live = () => m.shot && !m.shot.kept && !m.paused, hold = v => { if (m.shot) m.hand = v; };
  const moved = e => { if (!live() || !m.shot.open) return; const p = from ||= { x: e.clientX, y: e.clientY }; const d = Math.hypot(e.clientX - p.x, e.clientY - p.y), slack = e.pointerType === 'mouse' ? 5 : 13; if (d > slack) { m.nudge(Math.min(1, d / 90)); from = { x: e.clientX, y: e.clientY }; } };
  const keys = e => { if (!live()) return; if (e.code === 'Space') { if (e.type === 'keydown') { if (!e.repeat) hold(true); } else hold(false); e.preventDefault(); } else if (e.type === 'keydown' && !e.repeat && !['ShiftLeft', 'ShiftRight', 'KeyP', 'Escape', 'MetaLeft', 'ControlLeft', 'AltLeft'].includes(e.code)) m.nudge(0.8); };
  const down = e => { if (!live()) return; if (e.target.closest?.('#bRelight')) { finger = e.pointerId; from = { x: e.clientX, y: e.clientY }; hold(true); } else if (m.shot.open && !e.target.closest?.('#tools, .au-ring')) m.nudge(0.8); }, up = e => { if (e.pointerId === finger) { finger = null; hold(false); } };
  const listen = on => { const f = on ? 'addEventListener' : 'removeEventListener'; window[f]('keydown', keys, true); window[f]('keyup', keys, true); window[f]('pointerdown', down, true); window[f]('pointerup', up, true); window[f]('pointercancel', up, true); window[f]('pointermove', moved, true); window[f]('blur', blur); }, blur = () => hold(false);
  const tripod = on => { make(); document.body.classList.toggle('tripod', on); dom.root.hidden = !on; dom.root.className = 'au'; dom.ring.hidden = true; from = finger = null; listen(false); if (on) { listen(true); stood = null; } else film.free(); };

  // The camera stands on its three legs at the edge of the strip and looks over the jet at the mountains and the sky. It shakes when it is pushed.
  const view = m.view, hide = view.hide.bind(view); view.hide = x => { hide(x); if (dom.beat) dom.beat.hidden = true; if (stood || document.body.classList.contains('tripod')) tripod(false); if (base) { paintUniforms.uKeyNight.value.copy(base.key); paintUniforms.uShadeNight.value.copy(base.shade); base = null; } sky = 0; };
  view.eye = (x, camera, dt) => {
    if (!m.shot) { if (stood) { stood = null; camera.fov = fov; camera.updateProjectionMatrix(); } return false; }
    if (!stood) {
      const F = view.fields.tos, S0 = TROMSO.s0 + STAND, W0 = besides(TROMSO), p = new THREE.Vector3(...F.world(S0 - 17, -TROMSO.half + 2.5, 1.7)), u = p.clone().normalize(), a = V(TROMSO.along), b = V(TROMSO.right), yaw = 0.86; stood = { p, u, f: a.multiplyScalar(Math.cos(yaw)).addScaledVector(b, Math.sin(yaw)).addScaledVector(u, camera.aspect > 1.9 ? 0.25 : 0.31).normalize() }; fov = camera.fov; void W0;
    }
    const want = camera.aspect > 1.9 ? 56 : 62; if (camera.fov !== want) { camera.fov = want; camera.updateProjectionMatrix(); }
    wobble += dt; const j = m.shot.jolt, look = stood.p.clone().addScaledVector(stood.f, 10), side = new THREE.Vector3().crossVectors(stood.f, stood.u); look.addScaledVector(side, 0.62 * j * Math.sin(wobble * 23) + bent[0]).addScaledVector(stood.u, 0.45 * j * Math.sin(wobble * 31 + 1) + bent[1]);
    camera.position.copy(stood.p); camera.up.copy(stood.u).addScaledVector(side, 0.05 * j * Math.sin(wobble * 17)); camera.lookAt(look); return true;
  };
  let fresh = false; const bent = [0, 0]; let pushes = 0;   // a tripod that was pushed does not stand quite where it stood before: from then on everything lands beside its own picture
  view.after = r => { const s = m.shot; if (!s || !(s.open || s.shown)) return; film.run(r, s.light, fresh); fresh = false; };

  const animate = view.animate.bind(view); view.animate = (x, t, dt, plane, camera) => {
    animate(x, t, dt, plane, camera); const n = m.named;
    if (n && dom.beat) { const k = m.t - n.since, i = k < 0 ? -1 : lightAt(n.rhythm, k); if (i !== beatI) { [...dom.beat.children].forEach((e, j) => e.classList.toggle('on', j === i)); beatI = i; if (i >= 0 && k < 9 && !m.paused) Sound.it?.blip(523, 523, BEAT[n.rhythm[i]] * 0.95, 'sine', 0.16); } }
    const s = m.shot; if (s && dom.root) { dom.root.style.setProperty('--k', s.light.toFixed(3)); dom.root.classList.toggle('open', s.open); dom.root.classList.toggle('print', !s.open && s.shown > 0); if (s.ring && (bell -= dt) <= 0) { bell = 1.9; trill(); } }
  };
  let bell = 0; const trill = () => { const s = Sound.it; if (!s?.ctx || s.muted) return; for (const d of [0, 0.42]) for (let i = 0; i < 6; i++) setTimeout(() => m.shot?.ring && s.blip(i % 2 ? 1180 : 940, i % 2 ? 1180 : 940, 0.06, 'triangle', 0.1), (d + i * 0.055) * 1000); };

  m.on((type, d) => {
    if (type === 'rhythm') beat(d?.rhythm); if (type === 'start') { beat(m.named?.rhythm); sky = m.sky; }
    if (type === 'tripod') tripod(d); if (type === 'shutter') { play('camera', d ? 0.5 : 0.9, d ? 0.8 : 1); fresh ||= d; from = null; dom.ring.hidden = true; } if (type === 'ringing') { dom.ring.hidden = !d; bell = 0; }
    if (type === 'shutter' && d) bent[0] = bent[1] = pushes = 0; if (type === 'jolt') { const a = 0.6 + 2.4 * pushes++; bent[0] += 0.34 * d * Math.cos(a); bent[1] += 0.2 * d * Math.sin(a); play('servo', 0.35 * d, 0.7); } if (type === 'picture') play('win', 0.35); if (type === 'fjord') play('miss', 0.5); if (type === 'lamp') play('checkpoint', 0.5);
    if (type === 'fail' && dom.beat) dom.beat.hidden = true;
  });
}
export { NEED, smooth, topOf };
