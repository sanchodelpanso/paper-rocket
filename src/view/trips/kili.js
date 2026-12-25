// What "Coffee from Kilimanjaro" (game/trips/kili.js) puts into the world: columns of hot air over the sand, with storks that circle up in them and a small white cloud on top, sacks of coffee, the red line
// where she will lift off, and the card on which he chooses how many sacks to take.
import { tr } from '../../story/lang.js';
import * as THREE from 'three';
import { R, clamp, heightDir, smooth } from '../../sim/planet.js';
import { STAND, at, besides } from '../../game/planeFlight.js';
import { COLUMNS, KILI, MOST, ROOM, lift, runOf } from '../../game/trips/kili.js';
import { merge, prep, rng } from '../toy.js';
import { mesh } from '../airfield.js';
import { Ribbons } from '../ribbons.js';
import { heads, raise, standWith, thunderhead } from '../standing.js';

const UP = new THREE.Vector3(0, 1, 0), M4 = () => new THREE.Matrix4(), HOT = ['#ffc94f', '#fff8dc'];
const mix = (a, b, k) => a + (b - a) * k;

// ---------- A white stork ----------
// Nose along +x, wings wide open: storks hardly beat their wings, they ride on the warm air. About 2 m from tip to tip, drawn larger.
function stork() {
  const wing = e => { const g = new THREE.BufferGeometry(), P = (x, y, z) => [x, y, e * z], tri = [], col = [], W = new THREE.Color('#fffdf6'), B = new THREE.Color('#2b2a30'); const quad = (a, b, c, d, k) => { for (const p of [a, b, c, a, c, d]) { tri.push(...p); col.push(k.r, k.g, k.b); } };
    quad(P(0.17, 0.03, 0.04), P(0.2, 0.09, 0.5), P(0.05, 0.08, 0.5), P(0, 0.03, 0.04), W); quad(P(0, 0.03, 0.04), P(0.05, 0.08, 0.5), P(-0.12, 0.07, 0.5), P(-0.16, 0.02, 0.04), B);   // white in front, black behind
    quad(P(0.2, 0.09, 0.5), P(0.1, 0.17, 0.98), P(-0.02, 0.17, 0.96), P(-0.12, 0.07, 0.5), B); g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(tri.length / 3 * 2).fill(0), 2)); g.computeVertexNormals(); return g; };
  const flat = g => (g.index ? g.toNonIndexed() : g), body = [prep(new THREE.SphereGeometry(0.11, 8, 6).scale(2.3, 0.9, 1), '#fffdf6'), prep(new THREE.CylinderGeometry(0.03, 0.045, 0.3, 6).rotateZ(-1.35).translate(0.36, 0.03, 0), '#fffdf6'), prep(new THREE.SphereGeometry(0.05, 6, 5).translate(0.52, 0.065, 0), '#fffdf6'), prep(new THREE.ConeGeometry(0.026, 0.26, 5).rotateZ(-Math.PI / 2).translate(0.68, 0.06, 0), '#e0452c'), prep(new THREE.BoxGeometry(0.42, 0.025, 0.05).translate(-0.42, -0.01, 0), '#e0452c')];
  return merge([wing(1), wing(-1), ...body].map(flat));
}

// ---------- Columns of hot air ----------
const caps = [];   // the small cloud on top of each: where warm air stops rising, its water turns to cloud (view/standing.js)
function columns(G) {
  const bird = stork(), birdMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#b8b0a0', emissiveIntensity: 0.5 });
  const O = new THREE.Object3D(), N = 19;
  return COLUMNS.map((C, i) => {
    const r = rng(40 + i), ground = heightDir(...C.at), up = new THREE.Vector3(...C.at), foot = up.clone().multiplyScalar(R + ground), g = new THREE.Group(); g.position.copy(foot); g.quaternion.setFromUnitVectors(UP, up); G.add(g); g.updateMatrixWorld(true);
    const list = Array.from({ length: 40 }, (_, k) => { const a = k * 2.4, d = C.r * (0.12 + 0.72 * Math.sqrt((k + 0.5) / 40)), p = new THREE.Vector3(Math.cos(a) * d, C.top * 0.48, Math.sin(a) * d).applyMatrix4(g.matrixWorld); return { p: [p.x, p.y, p.z], way: C.at, phase: r(), pace: 0.35 + 0.75 * lift(C, d, 200) / C.up, length: 34 + r() * 26, half: 1.5 + r() * 1.1 }; });
    const wind = new Ribbons(list, HOT, { range: C.top * 0.92, sway: 1.5 }); G.add(wind.mesh);
    const flock = new THREE.InstancedMesh(bird, birdMat, N), who = Array.from({ length: N }, (_, k) => ({ a: k * 0.7 + r() * 0.5, d: 34 + r() * 60, h: r(), w: 0.85 + r() * 0.3 })); flock.frustumCulled = false; g.add(flock);
    const side = i % 2 ? 1 : -1, puffs = thunderhead(r, { W: C.r * 0.33, H: C.r * 0.52, out: side, lean: [0, 0.1], big: false }).map(([x, y, z, q, bud]) => [x - side * C.r * 0.18, y, z, q, bud]), cap = heads(puffs, C.r * 0.3), way = v => v.applyQuaternion(g.quaternion).toArray(); cap.position.y = C.top + 5; g.add(cap);
    caps[i] = raise(r, puffs, { at: C.at, base: ground + C.top + 5, X: way(new THREE.Vector3(1, 0, 0)), Z: way(new THREE.Vector3(0, 0, 1)) });
    return { group: g, base: wind.mesh, at: up.clone().multiplyScalar(R + C.top * 0.6), far: 5600, state: m => m.rings[i], step: (dt, t, plane, camera, m, d) => {
      wind.uT ||= wind.u.uT; wind.uT.value = t; wind.flow += dt * C.up * 1.35; const k = clamp((m.sun ?? 40) / 14, 0.35, 1); wind.day = k; flock.visible = d < 1900;
      if (flock.visible) { who.forEach((b, j) => { const h = (b.h + t * 0.016) % 1, a = b.a + t * 0.17 * b.w * (60 / b.d), s = 6.4 * smooth(0, 0.08, h) * (1 - smooth(0.92, 1, h)); O.position.set(Math.cos(a) * b.d, 40 + (1 - (1 - h) ** 2.2) * (C.top + 20), Math.sin(a) * b.d); O.rotation.set(0, -a - Math.PI / 2, 0); O.rotateX(0.42); O.scale.setScalar(s); O.updateMatrix(); flock.setMatrixAt(j, O.matrix); }); flock.instanceMatrix.needsUpdate = true; }
    } };
  });
}

// ---------- On the strip ----------
const sackGeo = () => merge([prep(new THREE.SphereGeometry(0.72, 12, 8).scale(1.25, 0.66, 0.86), '#d9b27c'), prep(new THREE.CylinderGeometry(0.1, 0.17, 0.2, 7).rotateZ(-1.45).translate(0.94, 0.05, 0), '#c79a5e'), prep(new THREE.TorusGeometry(0.13, 0.035, 5, 10).rotateY(Math.PI / 2).translate(0.86, 0.04, 0), '#e2412f'), prep(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 14).scale(1, 1, 0.7).translate(0, 0.475, 0), '#3f8f4f')]);
function sacks(G, stage) {
  const F = stage.fields.kili, S0 = KILI.s0 + STAND, W0 = besides(KILI), list = Array.from({ length: MOST }, (_, i) => { const o = mesh(sackGeoOnce(), sackMat); o.matrixAutoUpdate = false; G.add(o); const row = i < 5 ? 0 : 1; return { o, k: 0, from: [S0 + 1.2 + (i % 5) * 1.75 + row * 0.85, 0.42 + row * 0.86, W0 + 5.3 + (i % 2) * 0.12], yaw: 1.5 + (i % 3 - 1) * 0.14 }; });
  return { group: null, at: F.at, far: 700, state: () => 'open', step: (dt, t, plane, camera, m) => { const show = m.picking || m.loaded; list.forEach((s, i) => { const want = i >= MOST - m.sacks ? 1 : 0; s.k = clamp(s.k + (want ? dt : -dt) * 2.6, 0, 1); const e = smooth(0, 1, s.k), hop = Math.sin(e * Math.PI) * 1.7; s.o.visible = show && s.k < 0.99; if (!s.o.visible) return; s.o.matrix.multiplyMatrices(F.group.matrix, F.lay(mix(s.from[0], S0 - 0.4, e), mix(s.from[1], 0.9, e) + hop, mix(s.from[2], W0 + 0.8, e), s.yaw)).multiply(M4().makeScale(1 - 0.5 * e, 1 - 0.5 * e, 1 - 0.5 * e)); }); } };
}
let geo = null; const sackGeoOnce = () => geo ||= sackGeo(), sackMat = new THREE.MeshLambertMaterial({ vertexColors: true });
// The red line across the strip: here she will fly. It lies as far out as she runs with what is in her now, and past the end of the strip if that is too much.
function line(G, stage) {
  const F = stage.fields.kili, S0 = KILI.s0 + STAND, wide = KILI.half * 2 + 2, g = new THREE.Group(); g.matrixAutoUpdate = false; G.add(g);
  const red = new THREE.MeshLambertMaterial({ color: '#e2412f', emissive: '#e2412f', emissiveIntensity: 0.45 }), pole = new THREE.MeshLambertMaterial({ color: '#fff6e6' }), cloth = [], marks = [], bar = mesh(new THREE.BoxGeometry(2.6, 0.12, wide).translate(0, 0.12, 0), red, false), C = new THREE.Vector3(), d2 = (camera, o) => camera.position.distanceTo(C.setFromMatrixPosition(o.matrixWorld)); g.add(bar); for (const e of [-1, 1]) { const p = mesh(new THREE.CylinderGeometry(0.16, 0.2, 13, 8).translate(0, 6.5, e * wide / 2), pole); g.add(p); marks.push(p); const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 4.6), new THREE.Vector2(7, 2.3)]), f = mesh(new THREE.ShapeGeometry(s).rotateY(-Math.PI / 2 * 1), red.clone(), false); f.material.side = THREE.DoubleSide; f.position.set(0, 8.2, e * wide / 2); g.add(f); cloth.push(f); }
  let at = 0; return { group: g, at: F.at, far: 1500, state: () => 'open', step: (dt, t, plane, camera, m) => {
    const on = m.picking || (m.loaded && m.phase === 'ground'), to = runOf(m.sacks, m.flap); if (!on) { at = 0; g.scale.setScalar(0); g.visible = false; return; } g.visible = true; at = at ? at + (to - at) * (1 - Math.exp(-dt * 7)) : to; const over = at > ROOM;
    g.matrix.multiplyMatrices(F.group.matrix, F.lay(S0 + at, over ? 0.6 * smooth(ROOM, ROOM + 30, at) : 0)); red.emissiveIntensity = over ? 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 8)) : 0.45; const big = clamp(d2(camera, g) / 110, 1, 3.2); marks.forEach(o => o.scale.set(1, big, 1)); bar.scale.x = clamp(big * 1.2, 1, 3.4); cloth.forEach((f, i) => { f.scale.setScalar(big); f.position.y = 13 * big - 4.7 * big; f.rotation.y = Math.sin(t * 2.4 + i) * 0.22; });
  } };
}

// ---------- The card ----------
const SACK = '<svg viewBox="0 0 48 44"><path d="M9 12c-7 9-7 24 0 28 6 3 24 3 30 0 7-4 7-19 0-28-4-3-26-3-30 0z" fill="#d9b27c" stroke="#8a6234" stroke-width="2"/><path d="M15 11 11 3l7 3 6-4 6 4 7-3-4 8z" fill="#c79a5e" stroke="#8a6234" stroke-width="2" stroke-linejoin="round"/><path d="M14 11h20" stroke="#e2412f" stroke-width="3.4" stroke-linecap="round"/><ellipse cx="24" cy="27" rx="8" ry="9" fill="#6b4326"/><path d="M24 19c-4 5 4 10 0 16" stroke="#d9b27c" stroke-width="2.2" fill="none"/></svg>';
const FLAP = deg => `<svg viewBox="0 0 74 26"><path d="M3 13C7 4 24 5 42 9v6C26 16 8 18 3 13z" fill="#8d99a8"/><path d="M41 9.500l27 3.500-27 2z" fill="#e2412f" style="transform: rotate(${deg}deg)"/></svg>`;
const PLANE = '<svg viewBox="0 0 34 32"><path d="M33 16c-3-3-8-3-12-3L12 1H8l4 12H6L3 9H1l2 7-2 7h2l3-4h6L8 31h4l9-12c4 0 9 0 12-3z" fill="#fff6e6" stroke="#33301f" stroke-width="1.6"/></svg>';
const T = { less: { es: 'Una bolsa menos', en: 'One sack less' }, more: { es: 'Una bolsa más', en: 'One sack more' }, sacks: { es: 'bolsas', en: 'sacks' }, flaps: { es: 'Flaps', en: 'Flaps' }, go: { es: '¡Vamos!', en: 'Go!' } };
class Card {
  constructor(play) {
    const el = this.el = document.createElement('div'); el.className = 'kl'; el.hidden = true; this.play = play; this.n = 2; this.f = 0;
    el.innerHTML = `<div class="kl-way">${PLANE}<i></i></div><div class="kl-row"><button class="kl-more" data-d="-1" aria-label="${tr(T.less)}">−</button><div class="kl-sacks">${Array.from({ length: MOST }, (_, i) => `<button data-n="${i + 1}" aria-label="${i + 1} ${tr(T.sacks)}">${SACK}</button>`).join('')}</div><button class="kl-more" data-d="1" aria-label="${tr(T.more)}">+</button></div>
      <div class="kl-row"><span>${tr(T.flaps)}</span>${[0, 24, 48].map((d, i) => `<button class="kl-flap" data-f="${i / 2}" aria-label="${tr(T.flaps)} ${i}/2">${FLAP(d)}</button>`).join('')}<button class="kl-go">${tr(T.go)}</button></div>`; document.body.append(el);
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.blur(); if (b.dataset.d) this.pick(this.n + +b.dataset.d); else if (b.dataset.n) this.pick(+b.dataset.n === this.n ? this.n - 1 : +b.dataset.n); else if (b.dataset.f) this.pick(this.n, +b.dataset.f); else this.go(); });
    this.keys = e => { if (el.hidden || e.metaKey || e.ctrlKey) return; const c = e.code; if (/^(ArrowRight|ArrowUp|KeyD|KeyW|Equal)$/.test(c)) this.pick(this.n + 1); else if (/^(ArrowLeft|ArrowDown|KeyA|KeyS|Minus)$/.test(c)) this.pick(this.n - 1); else if (c === 'KeyF') this.pick(this.n, (this.f + 0.5) % 1.5); else if (c === 'Space' || c === 'Enter') { if (!e.repeat) this.go(); } else return; e.preventDefault(); e.stopImmediatePropagation(); };
  }
  open(d, m) { this.d = d; this.m = m; this.n = m.sacks || 2; this.f = m.flap || 0; this.el.hidden = false; document.body.classList.add('kl-open'); addEventListener('keydown', this.keys, true); this.draw(); }
  close() { if (this.el.hidden) return; this.el.hidden = true; document.body.classList.remove('kl-open'); removeEventListener('keydown', this.keys, true); }
  pick(n, f = this.f) { n = clamp(n, 1, MOST); if (n === this.n && f === this.f) return; if (n !== this.n) this.play('touchdown', 0.25, n > this.n ? 1.2 : 1.6); else this.play('servo', 0.4); this.n = n; this.f = f; this.d.set(n, f); this.draw(); }
  draw() { const e = this.el; e.querySelectorAll('[data-n]').forEach(b => b.classList.toggle('on', +b.dataset.n <= this.n)); e.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('on', +b.dataset.f === this.f)); e.querySelector('.kl-way i').style.left = `${Math.min(117, 100 * runOf(this.n, this.f) / ROOM)}%`; }
  go() { this.play('click', 0.8); this.close(); this.d.done(); }
}

export function dress(m, { trip, play }) {
  trip(m, { extras: [G => columns(G), function (G) { return [sacks(G, this), line(G, this)]; }] }); m.clouds = -0.3; standWith(m.view, () => [caps, COLUMNS.map(C => ({ c: new THREE.Vector3(...C.at).multiplyScalar(R + 300), r: 220 }))]);
  let card = null; const leave = m.leave, reset = m.reset; m.leave = function (...a) { card?.close(); return leave?.apply(this, a); }; m.reset = function (...a) { card?.close(); return reset.apply(this, a); };
  m.on((type, d) => { if (type === 'load') (card ||= new Card(play)).open(d, m); if (type === 'lift') { play('hoop', 0.5, 1.1); play('wind', 0.4, 1.3); } if (type === 'takeoff' && m.loaded) play('cheer', 0.5); });
}
