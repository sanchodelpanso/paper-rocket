// Asset slots. The game runs without any files here: each slot falls back to something made in code.
// When assets/manifest.json lists a file that exists (music from a local model, textures from an
// image model), it is used instead. See manifest.json for the prompts used to make each one.
import * as THREE from 'three';

export class Assets {
  constructor() { this.manifest = { music: {}, textures: {} }; this.tracks = {}; this.current = null; this.sound = null; }

  async load() {
    try { const r = await fetch('assets/manifest.json'); if (r.ok) this.manifest = await r.json(); } catch {}
    this.tracks = this.manifest.music || {};   // whether a file is really there shows when it is fetched: a HEAD request finds nothing without a network, even if the file is in the store (sw.js)
  }

  // Textures: returns a THREE.Texture for a slot, or null if no file was provided.
  async texture(id) {
    const t = this.manifest.textures?.[id]; if (!t?.file) return null;
    try {
      const tex = await new THREE.TextureLoader().loadAsync(t.file);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      return tex;
    } catch { return null; }
  }

  // Music: a file if one exists for the slot, else the code-made music box. It is decoded into the sound machine's mixer (audio.js), because a phone ignores the volume of a plain <audio>
  // element and would not start one in the middle of a flight. One piece fades into the next; the one that is playing already plays on.
  play(id) {
    const c = this.sound?.ctx, m = this.tracks[id]; if (!c || this.current?.id === id) return; this.stop();
    const t = this.current = { id, g: c.createGain(), s: null, box: null }; t.g.gain.value = 0; t.g.connect(this.sound.music);
    const box = () => { if (id === 'opening') { t.g.gain.value = 1; t.box = musicBox(c, t.g); } }; if (!m?.file) return box();
    this.piece(id, c).then(b => {
      if (this.current !== t) return; if (!b) return box(); const s = t.s = c.createBufferSource(); s.buffer = b; s.loop = !!m.loop; s.connect(t.g); s.start(); t.g.gain.setTargetAtTime(m.volume ?? 0.7, c.currentTime, 0.3);
      s.onended = () => { t.g.disconnect(); if (this.current === t) this.current = null; };
    });
  }
  stop() { const t = this.current; this.current = null; if (!t) return; const n = this.sound.ctx.currentTime; t.g.gain.setTargetAtTime(0, n, 0.25); t.s?.stop(n + 1.6); t.box?.stop(n + 1.6); }
  // A decoded piece takes some 30 MB, so only the last two are kept.
  piece(id, c) {
    const P = this.pieces ||= new Map(), had = P.get(id) || fetch(this.tracks[id].file).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(a => c.decodeAudioData(a)).catch(() => { P.delete(id); return null; });
    P.delete(id); P.set(id, had); for (const k of P.keys()) if (P.size > 2) P.delete(k); return had;
  }
}

// A small waltz on a music box: plucked triangle notes with a soft echo. About 30 seconds.
function musicBox(ctx, to) {
  const out = ctx.createGain(); out.gain.value = 0.16; out.connect(to);
  const echo = ctx.createDelay(); echo.delayTime.value = 0.33; const fb = ctx.createGain(); fb.gain.value = 0.28;
  echo.connect(fb).connect(echo); echo.connect(out);
  const N = n => 440 * Math.pow(2, (n - 69) / 12);
  // melody (MIDI, beats) in 3/4, then a bass note on each bar
  const tune = [[72, 1], [76, 1], [79, 1], [77, 2], [76, 1], [74, 1], [72, 1], [74, 1], [76, 3], [79, 1], [81, 1], [79, 1], [77, 2], [74, 1],
    [72, 1], [71, 1], [72, 1], [74, 3], [76, 1], [77, 1], [79, 1], [84, 2], [83, 1], [81, 1], [79, 1], [77, 1], [76, 3], [74, 1], [76, 1], [72, 1], [72, 3]];
  const bass = [48, 53, 55, 48, 45, 53, 55, 48, 53, 55, 48, 48];
  const beat = 0.42, t0 = ctx.currentTime + 0.15, nodes = [];
  const pluck = (f, t, d, v) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(g); g.connect(out); g.connect(echo); o.start(t); o.stop(t + d + 0.05); nodes.push(o);
  };
  for (let rep = 0; rep < 2; rep++) {
    let t = t0 + rep * 36 * beat;
    for (const [n, b] of tune) { pluck(N(n), t, 1.6, 0.5); pluck(N(n + 12), t, 0.6, 0.12); t += b * beat; }
    bass.forEach((n, i) => pluck(N(n), t0 + rep * 36 * beat + i * 3 * beat, 2.2, 0.35));
  }
  return { stop(t) { nodes.forEach(o => { try { o.stop(t); } catch {} }); } };
}
