// Optional interactive Sky & Space Stage Inspector (enabled via ?sky URL parameter or __game.skyPreview).
// Lets you jump directly to any of the four atmospheric stages, sweep altitude from 0 to 160 km,
// drag to look around, and tune sun angle, cloud coverage & half-res/full-res scaling in real time.
import * as THREE from 'three';
import { R, dirOfGeo, geoOfDir, clamp } from '../sim/planet.js';
import { altToKm, kmToAlt, stageForAlt } from './skySpace.js';
import { clockText, sunElevation, solarHours, space, DAY, moonPos, sunDir, eclipseAt } from '../sim/celestial.js';

// time: solar hours at the home field (sets the space clock; see sim/celestial.js).
export const STAGE_PRESETS = [
  { id: '1',  label: '1 · Troposphere',     lat: -36.5, lon: -57.2, altM: 120,   pitchDeg: 4,   yawDeg: 188, time: 15.0 },
  { id: '1b', label: '1B · Low Flight',     lat: -35.8, lon: -58.4, altM: 75,    pitchDeg: 6,   yawDeg: 175, time: 10.5 },
  { id: '2',  label: '2 · Stratosphere',    lat: -38.5, lon: -58.8, altM: 960,   pitchDeg: -22, yawDeg: 270, time: 19.0 },
  { id: '3',  label: '3 · Kármán Line',     lat: -34.0, lon: -55.0, altM: 3800,  pitchDeg: -42, yawDeg: 180, time: 18.6 },
  { id: '4',  label: '4 · Low Earth Orbit', lat: -8.0,  lon: -30.0, altM: 18500, pitchDeg: -90, yawDeg: 0,   time: 15.0 },
  { id: 'd',  label: 'Sunrise',             lat: -35.8, lon: -58.4, altM: 60,    pitchDeg: 4,   yawDeg: 95,  time: 5.0 },
  { id: 's',  label: 'Sunset',              lat: -35.8, lon: -58.4, altM: 60,    pitchDeg: 4,   yawDeg: 255, time: 19.4 },
  { id: 'n',  label: 'Night',               lat: -35.8, lon: -58.4, altM: 90,    pitchDeg: 8,   yawDeg: 200, time: 23.5 },
  // Events found from the orbits (the camera is aimed for you):
  { id: 'm',  label: 'Moon at night',  event: 'moon' },
  { id: 'e',  label: 'Solar eclipse',  event: 'solar' },
  { id: 'l',  label: 'Lunar eclipse',  event: 'lunar' },
];

// Search the orbits for an event, from the current time on. Returns { t, lat, lon } or null.
function findEvent(kind, from) {
  const home = dirOfGeo(-35.8, -58.4), up = home, at = home.map(x => x * (R + 80));
  const elevOf = (p, u) => { const d = [p[0] - at[0], p[1] - at[1], p[2] - at[2]], l = Math.hypot(...d); return (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / l; };
  for (let t = from; t < from + 400 * DAY; t += 15) {
    const m = moonPos(t), s = sunDir(t), ml = Math.hypot(...m), c = (m[0] * s[0] + m[1] * s[1] + m[2] * s[2]) / ml;
    if (kind === 'moon') {
      if (elevOf(m, up) > 0.6 && (s[0] * up[0] + s[1] * up[1] + s[2] * up[2]) < -0.25) return { t, lat: -35.8, lon: -58.4 };
    } else if (kind === 'solar') {
      if (c < 0.995) continue;
      // Where the shadow axis (from the Moon, away from the Sun) meets the ground.
      const b = m[0] * s[0] + m[1] * s[1] + m[2] * s[2], disc = b * b - (ml * ml - R * R);
      if (disc < 0) continue;
      const k = b - Math.sqrt(disc), pt = [m[0] - s[0] * k, m[1] - s[1] * k, m[2] - s[2] * k];
      const sunUp = (pt[0] * s[0] + pt[1] * s[1] + pt[2] * s[2]) / R;   // sine of the Sun's height there: 20°..55°
      if (sunUp > 0.34 && sunUp < 0.82 && eclipseAt(pt, t) > 0.995) { const [lat, lon] = geoOfDir(...pt); return { t, lat, lon }; }
    } else if (kind === 'lunar') {
      const al = m[0] * s[0] + m[1] * s[1] + m[2] * s[2]; if (al > 0) continue;
      const perp = Math.hypot(m[0] - s[0] * al, m[1] - s[1] * al, m[2] - s[2] * al);
      if (perp < R * 0.4) { const [lat, lon] = geoOfDir(...m.map(x => x / ml)); return { t, lat, lon }; }   // seen from under the Moon
    }
  }
  return null;
}

export class SkyPreview {
  constructor(camera, world, sky) {
    this.cam = camera;
    this.world = world;
    this.sky = sky;
    this.active = false;

    this.lat = -36.5;
    this.lon = -57.2;
    this.altM = 185;
    this.pitchDeg = 4;
    this.yawDeg = 215;

    this._up = new THREE.Vector3();
    this._east = new THREE.Vector3();
    this._north = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._look = new THREE.Vector3();
    this._panel = null;
    this._fps = 60;
    this._fpsAcc = 0;
    this._fpsFrames = 0;
  }

  enable(presetId = '1') {
    this.active = true;
    this.setPreset(presetId);
  }

  disable() {
    this.active = false;
    if (this._panel) this._panel.remove();
    this._panel = null;
  }

  setPreset(id) {
    const p = STAGE_PRESETS.find(x => x.id === String(id)) || STAGE_PRESETS[0];
    this.active = true;
    if (p.event) {
      const ev = findEvent(p.event, space.t + 60);
      if (!ev) { console.warn('sky inspector: no', p.event, 'found in 400 days'); return; }
      space.t = ev.t; this.sky._histOk = false;
      this.lat = ev.lat; this.lon = ev.lon; this.altM = p.event === 'moon' ? 80 : 120;
      const target = p.event === 'solar' ? sunDir(ev.t).map(x => x * 1e6) : moonPos(ev.t);
      this.aimAt(target);
      this._syncUI();
      return;
    }
    this.lat = p.lat; this.lon = p.lon; this.altM = p.altM;
    this.pitchDeg = p.pitchDeg; this.yawDeg = p.yawDeg;
    this.sky.setTime(p.time);
    this._syncUI();
  }

  // Turn the camera toward a world point (sets yaw and pitch in the local north/east frame).
  aimAt(target) {
    const up = dirOfGeo(this.lat, this.lon), pos = up.map(x => x * (R + this.altM));
    const np = dirOfGeo(89.9, 0), nd = np[0] * up[0] + np[1] * up[1] + np[2] * up[2];
    let north = np.map((x, i) => x - nd * up[i]); const nl = Math.hypot(...north); north = north.map(x => x / nl);
    const east = [north[1] * up[2] - north[2] * up[1], north[2] * up[0] - north[0] * up[2], north[0] * up[1] - north[1] * up[0]];
    const d = [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]], l = Math.hypot(...d);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    this.pitchDeg = Math.asin(dot(d, up) / l) * 180 / Math.PI;
    this.yawDeg = (Math.atan2(dot(d, east), dot(d, north)) * 180 / Math.PI + 360) % 360;
  }

  setAltitude(altM, pitchDeg = null, yawDeg = null) {
    this.altM = Math.max(4, altM);
    if (pitchDeg != null) this.pitchDeg = pitchDeg;
    if (yawDeg != null) this.yawDeg = yawDeg;
    this.active = true;
    this._syncUI();
  }

  update(dt) {
    if (!this.active) return false;
    this._fpsAcc += dt; this._fpsFrames++;
    if (this._fpsAcc >= 0.4) {
      this._fps = Math.round(this._fpsFrames / this._fpsAcc);
      this._fpsAcc = 0; this._fpsFrames = 0;
    }

    const d = dirOfGeo(this.lat, this.lon);
    this._up.set(d[0], d[1], d[2]).normalize();

    // Local tangent north/east frame at (lat, lon)
    const np = dirOfGeo(89.9, 0);
    this._north.set(np[0], np[1], np[2]);
    this._north.addScaledVector(this._up, -this._north.dot(this._up));
    if (this._north.lengthSq() < 1e-5) this._north.set(1, 0, 0);
    this._north.normalize();
    this._east.crossVectors(this._north, this._up).normalize();

    const pos = this._up.clone().multiplyScalar(R + this.altM);
    const yaw = this.yawDeg * Math.PI / 180;
    const pitch = clamp(this.pitchDeg, -89.5, 80) * Math.PI / 180;

    // Horizontal heading on local tangent plane
    const horiz = this._north.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(this._east, Math.sin(yaw));
    if (this.pitchDeg <= -88) {
      // Full-Earth orbital view centered cleanly on the planet
      this.cam.position.copy(pos);
      this.cam.up.copy(this._north);
      this.cam.lookAt(0, 0, 0);
    } else {
      this._fwd.copy(horiz).multiplyScalar(Math.cos(pitch)).addScaledVector(this._up, Math.sin(pitch)).normalize();
      this._look.copy(pos).addScaledVector(this._fwd, 500);
      this.cam.position.copy(pos);
      this.cam.up.copy(this._up);
      this.cam.lookAt(this._look);
    }

    this._updateReadout();
    return true;
  }

  mountUI() {
    if (this._panel) return;
    const el = document.createElement('div');
    el.id = 'sky-inspector';
    el.style.cssText = `
      position:fixed; top:14px; right:14px; z-index:9999; width:268px;
      background:rgba(12,18,30,0.82); color:#eef5ff; backdrop-filter:blur(10px);
      border:1px solid rgba(140,200,255,0.28); border-radius:14px; padding:12px 14px;
      font:500 12px/1.35 system-ui,-apple-system,sans-serif; box-shadow:0 10px 30px rgba(0,0,0,0.35);
      user-select:none;
    `;
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <b style="font-size:13px;letter-spacing:0.2px">Sky &amp; Space Stages</b>
        <span id="sk-fps" style="opacity:0.8;font-variant-numeric:tabular-nums">60 fps</span>
      </div>
      <div id="sk-stage" style="font-size:11px;color:#8be4ff;margin-bottom:8px;font-variant-numeric:tabular-nums"></div>
      <div id="sk-btns" style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:10px"></div>
      <label style="display:block;margin-bottom:6px">
        <div style="display:flex;justify-content:space-between"><span>Altitude</span><span id="sk-altv"></span></div>
        <input id="sk-alt" type="range" min="0" max="1000" value="150" style="width:100%">
      </label>
      <label style="display:block;margin-bottom:6px">
        <div style="display:flex;justify-content:space-between"><span>Pitch</span><span id="sk-pitv"></span></div>
        <input id="sk-pit" type="range" min="-90" max="60" value="4" style="width:100%">
      </label>
      <label style="display:block;margin-bottom:6px">
        <div style="display:flex;justify-content:space-between"><span>Time (home)</span><span id="sk-sunv"></span></div>
        <input id="sk-sun" type="range" min="0" max="24" step="0.05" value="15" style="width:100%">
      </label>
      <label style="display:block;margin-bottom:6px">
        <div style="display:flex;justify-content:space-between"><span>Day of year</span><span id="sk-dayv"></span></div>
        <input id="sk-day" type="range" min="1" max="365" value="355" style="width:100%">
      </label>
      <label style="display:block;margin-bottom:6px">
        <div style="display:flex;justify-content:space-between"><span>Cloud Coverage</span><span id="sk-covv"></span></div>
        <input id="sk-cov" type="range" min="-30" max="30" value="0" style="width:100%">
      </label>
      <div style="display:flex;gap:6px;margin-top:8px">
        <button id="sk-res" style="flex:1;padding:5px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:#fff;cursor:pointer;font-size:11px">Half-Res 50%</button>
        <button id="sk-shd" style="flex:1;padding:5px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:#fff;cursor:pointer;font-size:11px">Shadows: On</button>
      </div>
      <div style="margin-top:6px;opacity:0.65;font-size:10px">Drag canvas to look around · ?sky mode</div>
    `;
    document.body.appendChild(el);
    this._panel = el;

    const btns = el.querySelector('#sk-btns');
    for (const p of STAGE_PRESETS) {
      const b = document.createElement('button');
      b.textContent = p.label;
      b.style.cssText = 'padding:5px 6px;border-radius:8px;border:1px solid rgba(150,210,255,0.25);background:rgba(60,130,210,0.22);color:#eef6ff;cursor:pointer;font-size:11px;text-align:left';
      b.onclick = () => this.setPreset(p.id);
      btns.appendChild(b);
    }

    const altEl = el.querySelector('#sk-alt');
    const pitEl = el.querySelector('#sk-pit');
    const sunEl = el.querySelector('#sk-sun');
    const covEl = el.querySelector('#sk-cov');

    // Logarithmic altitude slider covering 4 m .. 24,000 m smoothly
    altEl.oninput = () => {
      const t = Number(altEl.value) / 1000;
      this.altM = 4 * Math.pow(24000 / 4, t);
      this._syncUI(false);
    };
    pitEl.oninput = () => { this.pitchDeg = Number(pitEl.value); this._syncUI(false); };
    sunEl.oninput = () => { this.sky.setTime(Number(sunEl.value)); this._syncUI(false); };
    const dayEl = el.querySelector('#sk-day');
    dayEl.oninput = () => { this.sky.setDay(Number(dayEl.value)); this._syncUI(false); };
    covEl.oninput = () => { this.sky.coverage = Number(covEl.value) / 100; this._syncUI(false); };

    const resBtn = el.querySelector('#sk-res');
    resBtn.onclick = () => {
      const next = this.sky.resolutionScale < 0.75 ? 1.0 : 0.5;
      this.sky.setResolutionScale(next);
      resBtn.textContent = next < 0.75 ? 'Half-Res 50%' : 'Full-Res 100%';
    };
    const shdBtn = el.querySelector('#sk-shd');
    shdBtn.onclick = () => {
      this.sky.cloudShadows = this.sky.cloudShadows > 0.5 ? 0.0 : 1.0;
      shdBtn.textContent = this.sky.cloudShadows > 0.5 ? 'Shadows: On' : 'Shadows: Off';
    };

    // Drag canvas to rotate camera look direction
    let dragging = false, lx = 0, ly = 0;
    const canvas = document.getElementById('view');
    canvas?.addEventListener('pointerdown', e => { if (!this.active) return; dragging = true; lx = e.clientX; ly = e.clientY; });
    addEventListener('pointermove', e => {
      if (!dragging || !this.active) return;
      this.yawDeg = (this.yawDeg + (e.clientX - lx) * 0.25 + 360) % 360;
      this.pitchDeg = clamp(this.pitchDeg - (e.clientY - ly) * 0.2, -90, 60);
      lx = e.clientX; ly = e.clientY;
      this._syncUI(false);
    });
    addEventListener('pointerup', () => { dragging = false; });

    this._syncUI();
  }

  _syncUI(syncSlider = true) {
    if (!this._panel) return;
    if (syncSlider) {
      const t = Math.log(Math.max(4, this.altM) / 4) / Math.log(24000 / 4);
      this._panel.querySelector('#sk-alt').value = Math.round(clamp(t, 0, 1) * 1000);
      this._panel.querySelector('#sk-pit').value = Math.round(this.pitchDeg);
      this._panel.querySelector('#sk-sun').value = this.sky.clock.hours.toFixed(2);
      this._panel.querySelector('#sk-day').value = this.sky.clock.day;
      this._panel.querySelector('#sk-cov').value = Math.round(this.sky.coverage * 100);
    }
    this._updateReadout();
  }

  _updateReadout() {
    if (!this._panel) return;
    const st = stageForAlt(this.altM);
    this._panel.querySelector('#sk-stage').textContent = `Stage ${st.index}: ${st.name} · ${st.altKm.toFixed(1)} km eq.`;
    this._panel.querySelector('#sk-altv').textContent = `${Math.round(this.altM)} m (${st.altKm.toFixed(1)} km)`;
    this._panel.querySelector('#sk-pitv').textContent = `${Math.round(this.pitchDeg)}°`;
    const c = this.sky.clock, elev = sunElevation(this.lat, this.lon, space.t);
    this._panel.querySelector('#sk-sunv').textContent = `${clockText(c.hours)} · here ${clockText(solarHours(this.lon, space.t))} · sun ${Math.round(elev)}°`;
    this._panel.querySelector('#sk-dayv').textContent = `${c.day}`;
    if (c.speed) this._panel.querySelector('#sk-sun').value = c.hours.toFixed(2);
    this._panel.querySelector('#sk-covv').textContent = `${this.sky.coverage >= 0 ? '+' : ''}${Math.round(this.sky.coverage * 100)}%`;
    this._panel.querySelector('#sk-fps').textContent = `${this._fps} fps`;
  }
}
