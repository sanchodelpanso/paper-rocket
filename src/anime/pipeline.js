// The anime look: the same world, drawn as a hand-painted background. Loaded by view/looks.js the first time it is asked for.
//
// It borrows the scene for the length of one render call: every visible object gets the painted twin of its material
// (materials.js), trees get their leafy geometry (foliage.js), and the painted sky and clouds are added; when the call is over
// (or fails) everything is put back. Nothing outside src/anime knows about it, and the classic pipeline is only read.
//
// A frame:
//   1 the solid world and the sky, into two pictures at once: colour, and gInfo (which way a surface faces, how strongly it is inked)
//   2 the clouds, marched through what stands in front of them, and laid over 1 (clouds.js)
//   3 smoke, glass, lights: whatever is transparent and writes no depth, over that
//   4 brush filter, ink and beams (post.js), onto the screen. After it, anyone may draw on top: see "over" below.
// overlay() paints a second scene over the finished picture: ships in space, the Moon's ground, an engine in its window.
// Dials: palette.js, live as __game.looks.anime.paint.
import { indoor } from '../garage/room.js';
import * as THREE from 'three';
import { R } from '../sim/planet.js';
import { horizonRadius } from '../view/bend.js';
import { gate } from '../view/gate.js';
import { frame } from './glsl.js';
import * as paint from './palette.js';
import { brushTexture, leafTexture } from './brushes.js';
import { Paints } from './materials.js';
import { isLeafy, leafyTree } from './foliage.js';
import { Cover } from './cover.js';
import { Clouds } from './clouds.js';
import { PaintedSky } from './sky.js';
import { Finish } from './post.js';

export function createAnime(sky, parts) { return new Anime(sky, parts); }

class Anime {
  constructor(sky, { renderer, world, terrain, decor, flyer }) {
    this.sky = sky; this.renderer = renderer; this.world = world; this.paint = paint; this.flyer = flyer;
    frame.uBrush.value = brushTexture(); frame.uLeaf.value = leafTexture();
    this.paints = new Paints(); this.clouds = new Clouds(renderer); this.dome = new PaintedSky(sky, this.clouds); this.finish = new Finish(); this.cover = terrain ? new Cover(renderer, { terrain, decor }) : null;   // cover: grass, crops, stones
    this.leafy = new Map();   // a tree's own geometry → its leafy one
    const grow = (name, k) => { if (!k?.geo?.attributes || this.leafy.has(k.geo)) return; const own = [k.geo, k.lo, k.far]; leafyTree(name, ...own).forEach((l, i) => l && this.leafy.set(own[i], l)); };
    for (const src of [terrain?.flora, decor?.kinds]) for (const [name, k] of Object.entries(src || {})) if (isLeafy(name)) grow(name, k);
    this.size = new THREE.Vector2(); this.saved = []; this.v = new THREE.Vector3(); this.clear = new THREE.Color(); this.time = 0; this.last = 0;
    this.rt = this.full = null; this.edges(/Apple/.test(navigator.vendor) ? 0 : 4); this.see = []; this.lamps = []; this.top = new THREE.Scene(); this.top.matrixWorldAutoUpdate = false;
    this.over = new Set();   // functions (renderer, camera, { depth, width, height }) called when the picture is finished, to draw on it; depth: the solid world's
  }
  enter() { this.last = 0; }
  leave() { this.drop(); this.freeSmall(); this.clouds.free(); this.cover?.leave(); }   // its pictures are big: give the memory back

  // How edges are smoothed: 4 samples for each pixel, or 0 and a cheap filter in post.js. Safari's engine takes 0 (the iOS app too): as soon as there are samples, it
  // adds a sample mask to every shader (`ANGLESampleMaskWriteEnabled` in the translated source, WEBGL_debug_shaders), and the chip can no longer skip what it need not compute. The ground alone then
  // costs 12 ms instead of 1 (23 Dec 2026, 1960 × 1225, M4 Max; Chrome: 0.7 ms more with samples). Look again when Apple has changed that.
  edges(samples) { this.samples = samples; this.drop(); this.freeSmall(); this.finish.soft(!samples); this.lay?.soft(!samples); }
  drop() { this.rt?.depthTexture.dispose(); this.rt?.dispose(); this.full?.dispose(); this.rt = this.full = null; }
  target(w, h) {
    if (this.rt?.width === w && this.rt.height === h) return this.rt;
    this.drop();
    const rt = this.rt = new THREE.WebGLRenderTarget(w, h, { count: 2, samples: this.samples, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, generateMipmaps: false });
    rt.textures[1].type = THREE.UnsignedByteType; rt.textures[1].minFilter = rt.textures[1].magFilter = THREE.NearestFilter;
    const d = rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter;
    const full = this.full = new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, generateMipmaps: false }); full.textures[1].type = THREE.UnsignedByteType; full.textures[1].minFilter = full.textures[1].magFilter = THREE.NearestFilter;
    const u = this.finish.u; u.tCol.value = full.textures[0]; u.tInfo.value = full.textures[1]; u.tDepth.value = d; u.uTexel.value.set(1 / w, 1 / h);
    return rt;
  }

  // A second scene over the finished picture, painted the same way. It has a depth of its own, so nothing of the world stands in
  // front of it. air: { vac: 0 in the air … 1 without any, hub: the middle of the body close by, key, shade, low: its light (see
  // airless() in glsl.js), reach: times the distances for the ink (small when far things are drawn big) }. at: { x, y, w, h }, in
  // pixels of the picture from its lower left corner: a window instead of the whole screen; back: a colour behind it there.
  // fx: air and gas in it (Overlay of garage/air.js, made with own: true), drawn over it.
  overlay(scene, camera, air = null, at = null, back = null, fx = null) {
    const r = this.renderer, full = r.getDrawingBufferSize(this.size), W = at ? Math.max(2, Math.round(at.w)) : full.width, H = at ? Math.max(2, Math.round(at.h)) : full.height, F = frame, u = this.lay ||= new Finish(true).soft(!this.samples), U = u.u;
    let rt = at ? this.small : this.target(W, H);
    if (at && (!rt || rt.width !== W || rt.height !== H)) { this.freeSmall(); rt = this.small = new THREE.WebGLRenderTarget(W, H, { count: 2, samples: this.samples, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, generateMipmaps: false }); rt.textures[1].type = THREE.UnsignedByteType; rt.textures[1].minFilter = rt.textures[1].magFilter = THREE.NearestFilter; const d = rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; }
    const saved = [], alpha = r.getClearAlpha(), auto = r.autoClear, bg = scene.background, veil = F.uVeilOn.value; r.getClearColor(this.clear); this.paints.follow();
    try {
      if (air) { F.uVac.value = air.vac ?? 1; F.uInkReach.value = air.reach ?? 1; if (air.hub) F.uHub.value.copy(air.hub); if (air.key) F.uVacKey.value.copy(air.key); if (air.shade) F.uVacShade.value.copy(air.shade); if (air.low) F.uVacLow.value.copy(air.low); }
      F.uVeilOn.value = 0; F.uCam.value.copy(camera.position); F.uTime.value = this.time;
      scene.traverseVisible(o => { if (!o.material || Array.isArray(o.material)) return; saved.push(o, o.material); o.material = this.paints.of(o.material); });
      scene.background = null; r.autoClear = false; r.setRenderTarget(rt); if (back) r.setClearColor(back, 1); else r.setClearColor(0x000000, 0); r.clear(true, true, false); gate.through(() => r.render(scene, camera));
    } finally {
      for (let i = 0; i < saved.length; i += 2) saved[i].material = saved[i + 1];
      F.uVac.value = 0; F.uInkReach.value = 1; F.uHub.value.set(0, 0, 0); F.uVeilOn.value = veil; scene.background = bg; r.setClearColor(this.clear, alpha); r.setRenderTarget(null);
    }
    U.tCol.value = rt.textures[0]; U.tInfo.value = rt.textures[1]; U.tDepth.value = rt.depthTexture; U.uTexel.value.set(1 / W, 1 / H); U.uBeam.value = 0; U.uProj.value.set(camera.near, camera.far, at ? Math.max(0.7, H / 700) : H / 1080, W / H);
    const pr = r.getPixelRatio(), vp = at && r.getViewport(new THREE.Vector4()); if (at) r.setViewport(at.x / pr, at.y / pr, W / pr, H / pr);
    gate.through(() => r.render(u.scene, u.cam)); if (fx) for (const f of fx) f.draw(r, camera, { depth: rt.depthTexture, width: W, height: H, x: at?.x, y: at?.y }); if (at) r.setViewport(vp); r.autoClear = auto;
  }
  freeSmall() { this.small?.depthTexture.dispose(); this.small?.dispose(); this.small = null; }

  // Everything the shaders read once a frame.
  set(camera, w, h) {
    const s = this.sky.compMat.uniforms, p = camera.position, alt = Math.max(0.5, p.length() - R), rEff = horizonRadius(alt), sun = frame.uSun.value.copy(s.u_lightDir.value).normalize();
    const now = performance.now() / 1000, dt = this.last ? Math.min(0.1, now - this.last) : 0; this.time += dt; this.last = now;
    frame.uCam.value.copy(p); frame.uCamAlt.value = alt; frame.uTime.value = this.time; frame.uEclipse.value = s.u_eclipseAir.value; frame.uSunHid.value = s.u_eclipseCam.value;
    this.dome.update(camera, Math.acos(rEff / (rEff + alt)));
    const f = this.finish.u, e = sun.dot(p) / p.length(); f.uProj.value.set(camera.near, camera.far, h / 1080, w / h);
    // Beams: from the sun, wherever it stands on or off the picture, as long as it is ahead.
    const v = this.v.copy(sun).transformDirection(camera.matrixWorldInverse), ahead = -v.z;
    f.uBeam.value = ahead > 0.05 ? 0.13 * Math.min(1, (ahead - 0.05) / 0.3) * Math.min(1, Math.max(0, (e + 0.02) / 0.12)) * Math.max(0, 1 - alt / 1500) * (1 - s.u_eclipseCam.value) * indoor.beam : 0;
    if (f.uBeam.value) f.uSunAt.value.set(0.5 + 0.5 * v.x / ahead * camera.projectionMatrix.elements[0], 0.5 + 0.5 * v.y / ahead * camera.projectionMatrix.elements[5]);
    // The fan of beams hangs in the sky, not on the screen: it turns when the camera rolls.
    if (f.uBeam.value) { const m = v.copy(p).transformDirection(camera.matrixWorldInverse); f.uBeamTurn.value = Math.atan2(m.y, m.x) - Math.PI / 2; }
    this.clouds.update(camera, this.time, dt, this.flyer?.());
  }

  render(scene, camera) {
    const r = this.renderer, { width: w, height: h } = r.getDrawingBufferSize(this.size), rt = this.target(w, h);
    r.info.reset();
    this.paints.follow(); this.set(camera, w, h);
    let grown = null; try { grown = this.cover?.update(scene, camera, this.time); } catch (e) { console.error('no plants on the land', e); this.cover = null; }   // (it may not cost us the picture)
    const saved = this.saved, see = this.see, lamps = this.lamps, bg = scene.background, alpha = r.getClearAlpha(), auto = r.autoClear, shadows = r.shadowMap.autoUpdate; r.getClearColor(this.clear); saved.length = see.length = lamps.length = 0;
    try {
      scene.traverseVisible(o => {
        if (o.isLight) lamps.push(o); if (!o.material) return;
        const leaf = this.leafy.get(o.geometry), m = this.paints.of(o.material, !!leaf);
        saved.push(o, o.material, o.geometry, o.layers.mask); o.material = m; if (leaf) o.geometry = leaf;
        if (m.transparent && !m.depthWrite && !o.children.length) { see.push(o, o.layers.mask); o.layers.mask = 0; }   // for step 3
      });
      scene.add(this.dome.mesh); if (grown) scene.add(grown); scene.background = null; r.autoClear = false;
      r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(true, true, false); gate.through(() => r.render(scene, camera));   // what has no shader yet is left out (view/gate.js)
      this.clouds.draw(r, camera, rt); this.clouds.join(r, rt, this.full);
      // Drawn from a scene of their own that only borrows them, so they keep their place in the real one.
      const top = this.top.children; top.length = 0; top.push(...lamps); for (let i = 0; i < see.length; i += 2) { see[i].layers.mask = see[i + 1]; top.push(see[i]); }
      this.clouds.shell.updateMatrixWorld(); top.push(this.clouds.shell); r.shadowMap.autoUpdate = false; r.setRenderTarget(this.full); gate.through(() => r.render(this.top, camera));
    } finally {
      scene.remove(this.dome.mesh); if (grown) scene.remove(grown); this.top.children.length = 0; r.autoClear = auto; r.shadowMap.autoUpdate = shadows;
      for (let i = 0; i < saved.length; i += 4) { const o = saved[i]; o.material = saved[i + 1]; o.geometry = saved[i + 2]; o.layers.mask = saved[i + 3]; }
      saved.length = see.length = lamps.length = 0; scene.background = bg; r.setClearColor(this.clear, alpha); r.setRenderTarget(null);
    }
    r.render(this.finish.scene, this.finish.cam);
    for (const f of this.over) f(r, camera, { depth: rt.depthTexture, width: w, height: h });
  }
}
