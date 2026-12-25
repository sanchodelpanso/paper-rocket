// Speaks a line of lines.js and tells when it is over. The clock is the game's, not the sound's (tick), so a line lasts as long with the sound off, without its file, and in the test tools.
//   narrator.say('why')           speaks it, and returns its words for the caption
//   narrator.say('mum', 0.4, { phone: true })   the same as it sounds through a telephone or a radio
//   narrator.over                 has it been said (or read)?
import { Sound } from '../platform/audio.js';
import { LINES, fileOf, spoken, words } from './lines.js';

const READ = 0.34;   // seconds a word takes to be read, when nobody speaks
class Narrator {
  constructor() { this.left = 0; this.id = null; this.data = new Map(); this.now = null; }
  // Fetch lines ahead of time, so that they start at once.
  load(ids = Object.keys(LINES)) { return Promise.all(ids.map(id => this.fetch(id))); }
  fetch(id) { const D = this.data, f = fileOf(id); if (!D.has(f)) D.set(f, spoken(id) && typeof fetch === 'function' ? fetch(f).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null) : Promise.resolve(null)); return D.get(f); }
  async sound(id) { const c = Sound.it?.ctx, f = fileOf(id), a = await this.fetch(id); if (!c || !a) return null; if (a instanceof ArrayBuffer) { const b = c.decodeAudioData(a.slice(0)).catch(() => null); this.data.set(f, b); return b; } return a; }
  say(id, pause = 0.35, how = null) {
    const text = words(id), voice = spoken(id); if (!text) return ''; this.stop(); this.id = id; const quiet = !Sound.it?.ctx || Sound.it.muted || !voice, read = 0.6 + text.split(/\s+/).length * READ; this.left = (quiet ? read : voice[0]) + pause;
    if (!quiet) this.sound(id).then(b => { if (this.id === id && b && this.left > 0) this.now = Sound.it.speak(b, how); }); return text;
  }
  tick(dt) { if (this.left > 0 && (this.left -= dt) <= 0) this.id = null; }
  get over() { return this.left <= 0; }
  stop() { this.now?.stop(); this.now = null; this.left = 0; this.id = null; }
}
export const narrator = new Narrator();
