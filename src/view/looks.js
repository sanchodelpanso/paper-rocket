// Which art direction draws the world. The scene, the physics, the space clock and the lights are shared; a "look" is
// only the way a frame of them is turned into a picture:
//   anime    hand-painted anime background art (src/anime/): the default since 23 Dec 2026
//   classic  the bright toy planet (skySpace.js): always loaded, and what the dev panels ?land and ?sky open in
// A look never changes the scene. If the anime one fails to load or throws while drawing, the game goes back to classic (not when the graphics are gone: that is no fault of the look).
//
// Choose with ?look=classic or ?look=anime in the URL, the K key, the brush button in the toolbar (wide windows only: it would push the bar under the
// flight card) or "Painted look" in the pause card; the choice is remembered in this browser.
import * as THREE from 'three';
import { t as tongue } from '../story/lang.js';
const KEY = 'paperRocket.look2';   // (2: choices from before the painted look was the default are forgotten)

export class Looks {
  // sky: the classic pipeline (SkySpacePipeline). parts: what other looks may read (scene, world, terrain, decor...).
  constructor(sky, parts) {
    this.sky = sky; this.parts = parts; this.name = 'classic'; this.anime = null; this.busy = null;
    addEventListener('keydown', e => { if (e.code === 'KeyK' && !e.repeat && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA/.test(e.target.tagName)) this.toggle(); });
    this.button();
    const q = new URLSearchParams(location.search), asked = q.get('look');
    let kept = null; try { kept = localStorage.getItem(KEY); } catch {}
    this.ready = (asked || (q.has('land') || q.has('sky') ? 'classic' : kept || 'anime')) === 'anime' ? this.set('anime', false) : Promise.resolve();   // resolved: the first picture can be drawn
  }

  async set(name, keep = true) {
    if (name === 'anime' && !this.anime) {
      this.busy ||= import('../anime/pipeline.js').then(m => m.createAnime(this.sky, this.parts));
      try { this.anime = await this.busy; } catch (e) { console.error('anime look not available', e); this.busy = null; name = 'classic'; }
    }
    if (name !== this.name) {
      if (this.name === 'anime') this.anime.leave();
      this.name = name;
      if (name === 'anime') this.anime.enter();
    }
    if (keep) try { localStorage.setItem(KEY, name); } catch {}
    this.label();
  }
  label() {
    this.btn?.setAttribute('aria-pressed', this.name === 'anime');
    if (this.pauseBtn) this.pauseBtn.textContent = tongue(this.name === 'anime' ? 'Classic look' : 'Painted look');
  }
  toggle() { return this.set(this.name === 'anime' ? 'classic' : 'anime'); }

  failed(e) { if (this.parts.renderer.getContext().isContextLost()) throw e; console.error('anime look failed, back to classic', e); this.set('classic', false); }   // main.js leaves out a picture that fails because the graphics are gone
  render(scene, camera) {
    if (this.name === 'anime') {
      try { this.anime.render(scene, camera); return; } catch (e) { this.failed(e); }
    }
    this.sky.render(scene, camera);
  }

  // A second scene over the finished picture: ships in space, the Moon's ground, an engine in its window (at, back: see pipeline.js).
  overlay(scene, camera, air = null, at = null, back = null, fx = null) {
    const r = this.parts.renderer;
    if (this.name === 'anime') {
      try { this.anime.overlay(scene, camera, air, at, back, fx); return; } catch (e) { this.failed(e); }
    }
    const auto = r.autoClear, vp = at && r.getViewport(new THREE.Vector4()), pr = r.getPixelRatio(); r.autoClear = false; r.setRenderTarget(null);
    if (at) { const a = r.getClearAlpha(), c = r.getClearColor(new THREE.Color()); r.setViewport(at.x / pr, at.y / pr, at.w / pr, at.h / pr); r.setScissor(at.x / pr, at.y / pr, at.w / pr, at.h / pr); r.setScissorTest(true); if (back) { r.setClearColor(back, 1); r.clear(true, true, false); } r.setClearColor(c, a); }
    r.clearDepth(); r.render(scene, camera); if (at) { r.setScissorTest(false); r.setViewport(vp); } r.autoClear = auto;
  }

  button() {
    const tools = document.getElementById('tools'), before = document.getElementById('bSound'); if (!tools) return;
    const b = this.btn = document.createElement('button');
    b.id = 'bLook'; b.title = tongue('Painted look on / off (K)'); b.setAttribute('aria-label', tongue('Painted look')); b.setAttribute('aria-pressed', false);
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 3c-5 2-9 6-11 10l3 3c4-2 7-6 8-13z" fill="#e2a33c"/><path d="M8.5 13.5c-3 0-4 2-4 4 0 1.500-1 2.500-2.500 3 4 1 9 .5 9.500-4z" fill="#3d8fd6"/></svg>';
    b.onclick = () => { this.toggle(); b.blur(); };
    tools.insertBefore(b, before);
    const wide = matchMedia('(min-width: 1200px)'), fit = () => { b.style.display = wide.matches ? '' : 'none'; }; wide.addEventListener('change', fit); fit();
    const row = document.querySelector('#paused .row'), p = this.pauseBtn = document.createElement('button');
    p.className = 'alt'; p.textContent = tongue('Painted look'); p.onclick = () => { this.toggle(); p.blur(); }; row?.append(p); this.label();
  }
}
