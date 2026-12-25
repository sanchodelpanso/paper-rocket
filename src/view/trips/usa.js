// What "Four Postcards" (game/trips/usa.js) lays over the picture: the old photograph hanging in the air where June's grandmother took it, the finder of her camera, the new picture beside the old one,
// and in New York the album with all of them. Nothing of it is a guess: the photograph hangs so that it fills the finder exactly when he is where she was and looks where she looked, and the new pictures are cut out of the real one.
// While he takes pictures the plane flies itself, and one looks out of it through the camera: the view glides from behind the plane into the finder and back again (`eye`).
import { tr } from '../../story/lang.js';
import * as THREE from 'three';
import { R, clamp, smooth } from '../../sim/planet.js';
import { at, placeOn } from '../../game/trips/trip.js';
import { CARDS, DIP, FRAME, GOOD, SHARP, lookOf } from '../../game/trips/usa.js';
import { INK, mats, merge, prep } from '../toy.js';
import { addGoods, cyl, mesh } from '../airfield.js';

const HANG = 420, W = 600, H = 400, FAR = 1900;   // how far before the camera the photograph hangs (m) · its size on disk · from how far it is seen (m)
const HY = FRAME.h * Math.tan(FRAME.fov * Math.PI / 360), v3 = a => new THREE.Vector3(...a), $ = id => document.getElementById(id), old = c => `assets/map/old-${c.id}.webp`;
// Where her camera was, and the photograph before it.
function stand(c) {
  const up = v3(c.at), dir = v3(lookOf(c, c.turn, DIP)), eye = up.clone().multiplyScalar(R + c.alt), r = dir.clone().cross(up).normalize(), u = r.cross(dir); return { eye, up, dir, mid: eye.clone().addScaledVector(dir, HANG), top: u.clone().multiplyScalar(HY * HANG) };
}
// How much of the window's height the finder takes: less in a narrow window, and then the whole picture sees more, so that the finder always sees the same.
const share = aspect => Math.min(FRAME.h, 0.88 * aspect / FRAME.wide), fovOf = aspect => Math.atan(HY / share(aspect)) * 360 / Math.PI;
addGoods({ drum(o) {   // a drum of fuel
  o.add(mesh(merge([cyl(0.62, 0.62, 1.6, 0, 0, 0, '#3d8fd6', 14), ...[0.06, 0.55, 1.07, 1.56].map(y => prep(new THREE.TorusGeometry(0.63, 0.05, 5, 16).rotateX(Math.PI / 2).translate(0, y, 0), INK.cream)), cyl(0.1, 0.1, 0.08, 0.3, 1.6, 0, INK.gold, 8)]), mats.toy)); return () => {};
} });

const T = { same: { es: 'igual', en: 'the same' }, bring: { es: 'Poné su foto acá', en: 'Her picture goes in here' }, of: { es: 'de', en: 'of' }, then: { es: 'hace 70 años', en: '70 years ago' }, today: { es: 'hoy', en: 'today' }, sharp: { es: '¡nítida!', en: 'sharp!' }, yet: { es: 'todavía no', en: 'not yet' },
  apart: { es: 'Setenta años después', en: 'Seventy years apart' }, next: { es: 'la próxima', en: 'next time' } };
const BIG = '<svg viewBox="0 0 40 40"><path d="M37 20 22 5v9H4v12h18v9z"/></svg>';
export function dress(m, { trip, play }) {
  trip(m, { goods: [{ what: 'drum', field: 'ny', in: 'filling', from: [3.4, 6.6] }] }); m.clouds = -0.45;
  const spots = CARDS.map(stand), A = new THREE.Vector3(), B = new THREE.Vector3(), mine = []; let dom = null, last = performance.now(), print = null, snap = null, shown = {};
  const el = (html, to) => { const d = document.createElement('div'); d.innerHTML = html; const e = d.firstElementChild; to.append(e); return e; };
  const make = () => {
    if (dom) return; dom = { old: el(`<div class="us-old" hidden><img alt="" draggable="false"></div>`, document.body), find: el('<div class="us-find" hidden><i></i><i></i><i></i><i></i><b></b></div>', document.body), way: el(`<div class="us-way" hidden>${BIG}</div>`, document.body), flash: el('<div class="us-flash"></div>', document.body), pair: el('<div class="us-pair" hidden></div>', document.body), album: el('<div class="us-album" hidden></div>', document.body), card: el('<div class="us-card" hidden><img alt="" draggable="false"><span></span></div>', $('hud')) };
    for (const c of CARDS) new Image().src = old(c);
  };
  const set = (e, k, v) => { if (shown[k] !== v) { shown[k] = v; e(v); } }, hide = (k, v) => set(x => { dom[k].hidden = x; }, k, v), body = (k, on) => set(x => document.body.classList.toggle(k, x), k, on);
  const clear = () => { if (!dom) return; for (const k of ['old', 'find', 'way', 'pair', 'album', 'card']) hide(k, true); body('us-finder', false); body('us-open', false); body('us-print', false); body('us-test', false); print = snap = null; m.slow = 1; glide = 0; last2 = null; if (lens) { lens.fov = lens.was; lens.camera.fov = lens.was; lens.camera.updateProjectionMatrix(); lens = null; } };
  const v = m.view, away = v.hide.bind(v); v.hide = () => { away(); clear(); unhide(); }; const reset = m.reset; m.reset = function (keep) { clear(); if (!keep) mine.length = 0; return reset.call(this, keep); };

  // ---------- Looking through the camera ----------
  // glide: 0 behind the plane, 1 in the finder · last2: where the finder looked last (it stays there while the two pictures lie side by side)
  let glide = 0, last2 = null, lens = null, gone = null; const unhide = () => { if (gone) { for (const o of gone) o.visible = true; gone = null; } }, away2 = () => { gone ||= [window.__game.pv.group].filter(o => o.visible); gone.forEach(o => { o.visible = false; }); };
  const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), up = new THREE.Vector3(), eye = new THREE.Vector3(), to = new THREE.Vector3();
  // Where he looks from: on her line, as far along it as he is. Farther off than 200 m the plane may still be beside the line, so there it is the plane's own place.
  const look = (x, P) => {
    const c = CARDS[x.leg], q = c && x.aim && x.finder ? at(placeOn(c, x.x, 0), c.alt) : null; if (!q) return last2; up.set(P.up.x, P.up.y, P.up.z); eye.set(...q); const own = to.copy(P.p); eye.lerp(own, smooth(200, 460, -x.x)); return last2 = { p: eye.clone(), u: up.clone(), f: v3(lookOf(c, x.aim.az, x.aim.el)) };
  };
  v.eye = (x, camera, dt, P) => {
    if (v.pose != null) { const s = spots[v.pose]; camera.up.copy(s.up); camera.position.copy(s.eye); camera.lookAt(s.eye.clone().add(s.dir)); if (camera.fov !== FRAME.fov) { lens ||= { camera, was: camera.fov }; camera.fov = FRAME.fov; camera.updateProjectionMatrix(); } away2(); return true; }   // for tools/postcards.mjs
    const want = x.finder || snap || print?.good ? 1 : 0; if (!want && !glide || m.over) { glide = 0; if (lens) { camera.fov = lens.was; camera.updateProjectionMatrix(); lens = null; } unhide(); return false; }
    const l = look(x, P), chase = window.__game.cam; if (!l) return false; lens ||= { camera, was: camera.fov };
    glide = clamp(glide + (want ? dt / 0.9 : -dt / 0.8), 0, 1); if (snap) glide = 1; const k = glide * glide * (3 - 2 * glide);
    M.lookAt(l.p, to.copy(l.p).add(l.f), l.u); Q.setFromRotationMatrix(M);
    if (k >= 1) { camera.position.copy(l.p); camera.quaternion.copy(Q); chase.ready = false; }
    else { chase.toward = null; chase.update(dt, P); camera.position.lerp(l.p, k); camera.quaternion.slerp(Q, k); }   // between the two the ordinary camera flies along behind her, so that nothing jumps when it takes over again
    camera.up.copy(l.u); const fov = lens.was + (fovOf(camera.aspect) - lens.was) * k; if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); } if (k > 0.55) away2(); else unhide(); return 'keep';
  };
  // A finger or the mouse on the picture drags it: what one has hold of stays under the finger.
  let hold = null; const px = () => (lens ? lens.camera.fov : FRAME.fov) / innerHeight;
  $('view').addEventListener('pointerdown', e => { if (m.finder && !m.paused && !hold) hold = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => { if (hold?.id !== e.pointerId) return; if (!m.finder) { hold = null; return; } const k = px(); m.drag(-(e.clientX - hold.x) * k, (e.clientY - hold.y) * k); hold.x = e.clientX; hold.y = e.clientY; });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (hold?.id === e.pointerId) hold = null; });
  const box = camera => { const w = innerWidth, h = innerHeight, fh = share(camera.aspect) * h; return { w, h, fh, fw: fh * FRAME.wide, x: w / 2, y: h / 2 }; };
  const develop = (r, F) => { const c = document.createElement('canvas'), from = r.domElement, k = from.width / F.w; c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(from, (F.x - F.fw / 2) * k, (F.y - F.fh / 2) * k, F.fw * k, F.fh * k, 0, 0, W, H); return c; };

  v.after = (r, camera) => {
    const now = performance.now(), dt = m.paused ? 0 : Math.min(0.1, (now - last) / 1000); last = now; make(); if (v.pose != null) return; const F = box(camera), c = m.over ? null : m.card, P = m.P;
    if (snap) { const s = snap; snap = null; const pic = develop(r, F); if (m.t - m.shotAt < 0.4) { if (s.best) mine[s.i] = pic; lay(s, pic); } }   // later than that (skipped ahead): another place already
    if (print && (print.t -= dt) <= 0) { hide('pair', true); print = null; m.slow = 1; body('us-print', false); body('us-test', false); }
    // The old photograph in the air
    let ratio = 0, sx = 0, sy = 0, seen = false; const fly = c && m.phase === 'air' && !m.busy && P;
    if (fly) {
      const s = spots[c.i]; A.copy(s.mid).project(camera); B.copy(s.mid).add(s.top).project(camera); const front = A.z < 1 && A.z > -1, to = B.copy(s.mid).sub(camera.position), d = to.length(), k = to.dot(s.dir) / d; sx = (A.x + 1) / 2 * F.w; sy = (1 - A.y) / 2 * F.h;
      ratio = HANG / d; seen = front && k > 0.35 && d < FAR + HANG;
      if (seen) {
        B.copy(s.mid).add(s.top).project(camera); const bx = (B.x + 1) / 2 * F.w, by = (1 - B.y) / 2 * F.h, hh = 2 * Math.hypot(bx - sx, by - sy), roll = Math.atan2(bx - sx, sy - by), size = Math.max(hh, 34) / 200, near = smooth(0.4, 0.98, hh / F.fh), o = dom.old;
        set(i => { o.firstElementChild.src = old(CARDS[i]); }, 'oldpic', c.i); o.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) rotate(${roll.toFixed(4)}rad) scale(${size.toFixed(4)})`;
        o.style.opacity = ((0.97 - 0.47 * near) * smooth(1.45, 1.12, hh / F.fh) * smooth(0.35, 0.6, k) * (print?.good ? 0 : 1)).toFixed(3);
      }
    }
    hide('old', !seen);
    // The finder
    const on = !!(fly && m.finder && !print?.good && glide > 0.75); hide('find', !on); body('us-finder', !!(fly && m.finder));
    if (fly && m.finder) {
      const s = dom.find.style, fit = m.fit; set(x => { [s.left, s.top, s.width, s.height] = x.split(' '); document.body.style.setProperty('--usx', `${(F.x + F.fw / 2).toFixed(0)}px`); document.body.style.setProperty('--usb', `${(F.h - F.y - F.fh / 2).toFixed(0)}px`); }, 'box', [F.x - F.fw / 2, F.y - F.fh / 2, F.fw, F.fh].map(n => `${n.toFixed(0)}px`).join(' '));
      set(x => { dom.find.dataset.fit = x; }, 'level', fit >= SHARP ? 3 : fit >= GOOD ? 2 : fit >= 25 ? 1 : 0); set(x => { dom.find.lastElementChild.textContent = x; }, 'fit', fit > 0 ? `${fit}% ${tr(T.same)}` : tr(T.bring));
    }
    // Where is it? An arrow on the finder's rim as long as the photograph hangs outside.
    let off = false; if (on) { let dx = sx - F.x, dy = sy - F.y; if (!seen) { const s = spots[c.i], right = A.set(1, 0, 0).applyQuaternion(camera.quaternion).dot(B.copy(s.mid).sub(camera.position)); dx = right > 0 ? 1e4 : -1e4; dy = 0; } off = Math.abs(dx) > F.fw * 0.42 || Math.abs(dy) > F.fh * 0.5; if (off) { const a = Math.atan2(dy, dx), k = Math.min((F.fw / 2 + 30) / Math.abs(Math.cos(a) || 1e-6), (F.fh / 2 + 30) / Math.abs(Math.sin(a) || 1e-6)); dom.way.style.transform = `translate(${(F.x + Math.cos(a) * k).toFixed(0)}px, ${(F.y + Math.sin(a) * k).toFixed(0)}px) rotate(${a.toFixed(3)}rad)`; } }
    hide('way', !off);
    // The small card: what he is looking for
    const show = !!(c && !m.busy && (m.phase === 'air' || m.phase === 'ground' && !m.flown) && !m.finder && !print); hide('card', !show); if (show) set(i => { const n = CARDS[i], e = dom.card; e.firstElementChild.src = old(n); e.lastElementChild.innerHTML = `${tr(n.called)} <small>${i + 1} ${tr(T.of)} 4</small>`; e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); }, 'cardof', c.i);
    // The album
    const album = m.album != null && !m.over; if (album && shown.album !== false) page(); hide('album', !album); body('us-open', album);
  };
  const figure = (html, name, cls = '') => `<figure class="${cls}">${html}<figcaption>${name}</figcaption></figure>`;
  const lay = (s, pic) => {   // side by side
    const good = s.fit >= GOOD, c = CARDS[s.i], e = dom.pair; e.className = `us-pair ${good ? s.fit >= SHARP ? 'good sharp' : 'good' : 'bad'}`; e.innerHTML = figure(`<img src="${old(c)}" alt="">`, tr(T.then), 'then') + figure('', tr(T.today), 'now') + `<b>${s.fit}%<small>${good ? s.fit >= SHARP ? tr(T.sharp) : tr(T.same) : tr(T.yet)}</small></b>`; e.querySelector('.now').prepend(pic); shown.pair = null; hide('pair', false); print = { t: good ? 3 : 1.3, good }; body('us-print', good); body('us-test', !good); m.slow = good ? 0.2 : 1;
  };
  const page = () => {
    const e = dom.album; e.innerHTML = `<h3>${tr(T.apart)}</h3><div></div>`; CARDS.forEach((c, i) => { const p = m.pics[i], ok = p >= GOOD, d = el(`<section class="${ok ? '' : 'none'}">${figure(`<img src="${old(c)}" alt="">`, '', 'then')}${figure(ok ? '' : `<span>${tr(T.next)}</span>`, '', 'now')}<p>${tr(c.called)}${ok ? ` <b>${p}%</b>` : ''}</p></section>`, e.lastElementChild); if (ok) { const n = mine[i] || Object.assign(new Image(), { src: old(c) }); d.querySelector('.now').prepend(n); } d.style.setProperty('--n', i); });
  };
  m.on((type, d) => {
    if (type === 'shot') { snap = d; make(); play('camera', 0.9); if (d.fit >= GOOD) play('hoop', 0.45, 0.7 + d.fit / 160); else play('miss', 0.3); const f = dom.flash; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
    if (type === 'album') play('paper', 0.8); if (type === 'fuel') { play('puff', 0.6, 0.7); play('servo', 0.6, 0.7); } if (type === 'unload') play('paper', 0.7);
  });
}
