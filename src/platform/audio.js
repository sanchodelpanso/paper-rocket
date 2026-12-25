// Sound: recorded loops and effects from assets/sfx (made with tools/gen_audio.py). Any file that is missing
// falls back to the synthesised version: a buzzy little engine, wind that rises with speed, and little blips.
const LOOPS = ['engine', 'wind', 'meadow', 'sea', 'fan', 'jet', 'rocket', 'plasma', 'ion', 'crowd', 'drums', 'falls'];
const SHOTS = ['hoop', 'miss', 'checkpoint', 'takeoff', 'touchdown', 'crash', 'win', 'click', 'paper', 'stamp', 'tick', 'pop', 'backfire', 'spark',
  'starter', 'whoomph', 'ignition', 'fuse', 'decouple', 'chute', 'splash', 'beep', 'camera', 'puff', 'servo', 'chapter', 'roar', 'cheer', 'firework', 'whistle'];
const EXTRA = ['fan', 'jet', 'rocket', 'plasma', 'ion', 'crowd', 'drums', 'falls'];   // loops driven by loopTo (lessons, jet, rockets)

const NEAR = { pitch: 1, loud: 1, wind: 1 };   // heard from right behind the plane
export class Sound {
  // Sound.it: the one sound machine, for parts main.js does not hand it to (game/planeMissions.js). craft: the plane being flown.
  constructor() { this.ctx = null; this.muted = false; this.buf = {}; this.loop = {}; this.craft = null; Sound.it = this; }
  async load() {
    let slots = {};
    try { slots = (await (await fetch('assets/manifest.json')).json()).sfx || {}; } catch { return; }
    await Promise.all([...LOOPS, ...SHOTS].map(async id => {
      try {
        const r = await fetch(slots[id].file); if (!r.ok) return;
        const data = await r.arrayBuffer();
        this.buf[id] = data;
        if (this.ctx) await this.decode(id);
      } catch {}
    }));
  }
  async decode(id) {
    const data = this.buf[id];
    if (!(data instanceof ArrayBuffer)) return;
    try {
      this.buf[id] = await this.ctx.decodeAudioData(data.slice(0));
      if (!LOOPS.includes(id)) return;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
      s.buffer = this.buf[id]; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.master); s.start();
      this.loop[id] = { s, g };
    } catch { delete this.buf[id]; }
  }
  // Play a one-shot sample; returns false when there is none, so the caller can blip instead.
  play(id, vol = 0.6, rate = 1) {
    const b = this.buf[id];
    if (!this.ctx || !b || b instanceof ArrayBuffer) return false;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(this.master); s.start();
    return true;
  }
  start() {
    if (this.ctx) { this.wake(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const ctx = this.ctx = new C();
      // Everything goes out through one limiter: engine, wind, music and a voice at the same moment would go over the top otherwise. It makes everything a little louder by itself (the standard says so), the gain behind it takes that back.
      const lim = ctx.createDynamicsCompressor(), out = this.out = ctx.createGain(); lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.14; out.gain.value = 0.73; lim.connect(out).connect(ctx.destination);
      this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.7; this.master.connect(lim);
      this.music = ctx.createGain(); this.music.gain.value = this.muted ? 0 : 1; this.under = ctx.createGain(); this.music.connect(this.under).connect(lim);   // the music's own way out (assets.js); under: it steps back while somebody speaks
      this.voice = ctx.createGain(); this.voice.gain.value = this.muted ? 0 : 1; this.voice.connect(lim);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 2;
      this.eg = ctx.createGain(); this.eg.gain.value = 0; lp.connect(this.eg).connect(this.master);
      this.o1 = ctx.createOscillator(); this.o1.type = 'sawtooth';
      this.o2 = ctx.createOscillator(); this.o2.type = 'square';
      const g2 = ctx.createGain(); g2.gain.value = 0.45;
      this.o1.connect(lp); this.o2.connect(g2).connect(lp); this.o1.start(); this.o2.start();
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
      this.wg = ctx.createGain(); this.wg.gain.value = 0; n.connect(bp).connect(this.wg).connect(this.master); n.start();
      for (const id in this.buf) this.decode(id);
    } catch { this.ctx = null; }
  }
  setMuted(m) { this.muted = m; if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(m ? 0 : 0.7, t, 0.03); this.music.gain.setTargetAtTime(m ? 0 : 1, t, 0.06); this.voice.gain.setTargetAtTime(m ? 0 : 1, t, 0.03); }
  // Somebody speaks (story/narrator.js): the music goes down and comes back afterwards. phone: thin and close, as through a telephone or the radio.
  speak(buffer, how) {
    const phone = !!how?.phone, c = this.ctx; if (!c) return null; const s = c.createBufferSource(), g = c.createGain(), duck = (v, tau) => this.under.gain.setTargetAtTime(v, c.currentTime, tau); s.buffer = buffer; if (phone) { const lo = c.createBiquadFilter(), hi = c.createBiquadFilter(), mid = c.createBiquadFilter(); lo.type = 'highpass'; lo.frequency.value = 330; hi.type = 'lowpass'; hi.frequency.value = 3600; mid.type = 'peaking'; mid.frequency.value = 1700; mid.gain.value = 5; s.connect(lo).connect(mid).connect(hi).connect(g).connect(this.voice); } else s.connect(g).connect(this.voice); s.start(); duck(0.32, 0.12); const me = this.talk = {};
    s.onended = () => { g.disconnect(); if (this.talk === me) { this.talk = null; duck(1, 0.5); } }; return { stop: () => { g.gain.setTargetAtTime(0, c.currentTime, 0.04); try { s.stop(c.currentTime + 0.2); } catch {} } };
  }
  // All sound stands still while the game waits (pause) and while its tab is out of sight (sleep), and goes on from there.
  pause(p) { this.still = p; this.wake(); }
  sleep(off) { this.away = off; this.wake(); }
  wake() { if (!this.ctx) return; if (this.still || this.away) this.ctx.suspend(); else if (this.ctx.state !== 'running') this.ctx.resume(); }
  // ear: how the plane sounds from where the movie camera stands (view/cinema.js): pitch, loud, wind.
  engine(rpm, throttle, speed, on = true, ear = NEAR) {
    if (!this.ctx) return; this.ear = ear;
    if (this.craft?.cfg?.jet && (on || this.jetOn)) { this.jet(this.craft, on); if (on) return; } else if (this.jetOn) this.jet(null, false);
    const t = this.ctx.currentTime, f = (26 + rpm / 34) * ear.pitch;
    this.o1.frequency.setTargetAtTime(f, t, 0.05); this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    const e = this.loop.engine, w = this.loop.wind;
    this.eg.gain.setTargetAtTime(on && !e ? (0.05 + throttle * 0.09) * ear.loud : 0, t, 0.08);
    this.wg.gain.setTargetAtTime(w ? 0 : Math.min(0.25, (speed / 60) ** 2 * 0.22), t, 0.2);
    if (e) {
      e.s.playbackRate.setTargetAtTime((0.55 + Math.min(1.2, rpm / 2600) * 0.6) * ear.pitch, t, 0.08);
      e.g.gain.setTargetAtTime(on && rpm > 100 ? (0.1 + throttle * 0.16) * ear.loud : 0, t, 0.08);
    }
    if (w) w.g.gain.setTargetAtTime(on ? Math.min(0.35, (speed / 60) ** 2 * 0.3) * (0.5 + 0.5 * Math.min(1, (this.craft?.rho ?? 1.225) / 1.225)) * ear.wind : 0, t, 0.2);   // thin air rushes less
  }
  // The jet's voice: the whine of the fan climbs and falls with the shaft, the roar follows the push, and the wind rushes by.
  // Up high all of it gets thin, the wind most, and the fan hums a little higher (`thin`: 0 at the sea, 0.76 at 1,200 m); and when the fire goes out the whine runs down until only the wind is left.
  jet(P, on) {
    this.jetOn = on; const n = P?.n || 0, air = Math.min(1, (P?.rho ?? 1.225) / 1.225), hush = 0.45 + 0.55 * Math.sqrt(air), v = Math.min(1, (P?.speed || 0) / 145), out = P && !P.lit, thin = 1 - air;
    if (on) { const t = this.ctx.currentTime; this.eg.gain.setTargetAtTime(0, t, 0.08); this.wg.gain.setTargetAtTime(0, t, 0.2); this.loopTo('engine', 0, 1, 0.1); }
    const E = this.ear || NEAR; this.loopTo('fan', on ? (0.03 + 0.15 * n * n) * hush * (out ? 0.7 : 1) * E.loud : 0, (0.35 + 1.45 * n) * (1 + 0.12 * thin) * E.pitch, 0.12);
    this.loopTo('jet', on && !out ? (0.07 + 0.34 * (P.push / Math.max(P.engine, 0.2))) * hush * E.loud : 0, (0.6 + 0.55 * n) * E.pitch, out ? 0.05 : 0.14);
    this.loopTo('wind', on ? (0.05 + 0.3 * v * v) * (out ? 0.6 + 0.4 * air : 0.22 + 0.48 * air) * E.wind : 0, 0.8 + 0.5 * v + 0.3 * thin, 0.25);
  }
  // The land and the sea below, heard when flying low.
  ambience(meadow, sea) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.loop.meadow?.g.gain.setTargetAtTime(meadow * 0.3, t, 0.6);
    this.loop.sea?.g.gain.setTargetAtTime(sea * 0.22, t, 0.6);
  }
  // Any loop by name: volume, speed (pitch), and how fast it gets there. Calling it with 0 fades it out.
  loopTo(id, vol, rate = 1, tau = 0.08) {
    const l = this.loop[id]; if (!this.ctx || !l) return;
    const t = this.ctx.currentTime; l.g.gain.setTargetAtTime(vol, t, tau); l.s.playbackRate.setTargetAtTime(rate, t, tau);
  }
  quiet() { if (!this.ctx) return; this.engine(0, 0, 0, false); this.ambience(0, 0); for (const id of EXTRA) this.loopTo(id, 0); }
  blip(f0 = 660, f1 = 990, dur = 0.18, type = 'triangle', vol = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  // A radio that loses its voice, or finds one: a breath of static.
  hiss(dur = 1, vol = 0.15) {
    if (!this.ctx) return; const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + dur + 0.05);
  }
  crunch() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
    s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = 1400;
    g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 0.55);
  }
}
