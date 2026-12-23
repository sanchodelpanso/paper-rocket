// Keyboard, gamepad and touch input → throttle (0..1), pitch (+ nose up), roll (+ right), yaw (+ right), brake.
//
// Keys follow the usual flight-game layout: W/S or ↑/↓ push and pull the stick (W pushes the nose down, like a
// real stick; Y flips it), A/D or ←/→ roll, Q/E rudder, Shift/X throttle up/down (also + / − and the mouse wheel),
// B or Space brakes (in the jet's cockpit, in the air, Space is the spark: see `spark`). Keep pushing the throttle up at 100% (Shift, RT) to boost; the Boost button does it too. One-shot keys (gear, flaps, ...) are bound by main.js with bind().
// Gamepad (standard mapping): left stick pitch and roll, LB/RB rudder, RT/LT throttle, B brakes; buttons fire
// handlers named 'Pad0'..'Pad15' (A = Pad0, B = Pad1, X = Pad2, Y = Pad3, Start = Pad9).
const INVERT_KEY = 'paperRocket.invertPitch';

export class Input {
  constructor() {
    this.keys = new Set(); this.throttle = 0; this.pitch = 0; this.roll = 0; this.yaw = 0; this.brake = false; this.boost = false; this.boostBtn = false;
    this.padX = 0; this.padY = 0; this.handlers = {}; this.wheel = 0; this.padPrev = []; this.gamepad = false;
    this.spark = null;   // set by the HUD while a jet is in the air: Space (gamepad: A, when it answers true) then calls it instead of braking
    try { this.invert = localStorage.getItem(INVERT_KEY) === '1'; } catch { this.invert = false; }
    addEventListener('keydown', e => {
      if (e.target.closest?.('input, textarea, select')) return;   // typing in a panel (?land, ?sky) does not fly
      if (e.repeat) { if (this.keys.has(e.code)) return; }
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) this.spark?.();
      const h = this.handlers[e.code]; if (h && !e.repeat) { h(); e.preventDefault(); }
      if (/Arrow|Space/.test(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  bind(code, fn) { this.handlers[code] = fn; }
  // A hold-to-boost button (touch or mouse).
  bindBoost(btn) {
    const on = e => { this.boostBtn = true; try { btn.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); }, off = () => { this.boostBtn = false; };
    btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off); btn.addEventListener('pointercancel', off); btn.addEventListener('lostpointercapture', off);
  }
  // Flip the stick: W / ↑ pulls the nose up instead of pushing it down. Remembered between visits.
  toggleInvert() {
    this.invert = !this.invert;
    try { localStorage.setItem(INVERT_KEY, this.invert ? '1' : '0'); } catch {}
    return this.invert;
  }
  // The key that lifts the nose, for notes on screen.
  get upKey() { return this.invert ? 'W or ↑' : 'S or ↓'; }
  // Mouse wheel over the game: throttle (only read while flying, see update).
  bindWheel(el) { el.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY); }, { passive: true }); }
  // Thumb stick: drag up to climb, down to dive, sideways to bank. Springs back to centre.
  bindPad(pad, knob) {
    let id = null;
    const set = e => {
      const b = pad.getBoundingClientRect(), r = b.width / 2;
      let x = (e.clientX - b.left - r) / (r * 0.75), y = (e.clientY - b.top - r) / (r * 0.75);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.padX = x; this.padY = -y; knob.style.transform = `translate(${x * r * 0.75}px, ${y * r * 0.75}px)`;
    };
    pad.addEventListener('pointerdown', e => { id = e.pointerId; try { pad.setPointerCapture(id); } catch {} set(e); e.preventDefault(); });
    pad.addEventListener('pointermove', e => e.pointerId === id && set(e));
    const end = () => { id = null; this.padX = this.padY = 0; knob.style.transform = ''; };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end); pad.addEventListener('lostpointercapture', end);
  }
  // Throttle lever: drag anywhere on the track.
  bindLever(track, onChange) {
    let active = false;
    const set = e => { const b = track.getBoundingClientRect(); this.throttle = Math.min(1, Math.max(0, 1 - (e.clientY - b.top - 14) / (b.height - 28))); onChange?.(); };
    track.addEventListener('pointerdown', e => { active = true; try { track.setPointerCapture(e.pointerId); } catch {} set(e); e.preventDefault(); });
    track.addEventListener('pointermove', e => active && set(e));
    const end = () => active = false;
    track.addEventListener('pointerup', end); track.addEventListener('pointercancel', end);
  }
  // The first connected gamepad: axes and buttons, with button presses sent to the 'PadN' handlers.
  readPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find(p => p && p.connected);
    if (!gp) { this.gamepad = false; return null; }
    this.gamepad = true;
    const btn = i => gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0;
    gp.buttons.forEach((b, i) => { const on = b.pressed; if (on && !this.padPrev[i] && !(i === 0 && this.spark?.())) this.handlers['Pad' + i]?.(); this.padPrev[i] = on; });
    const dz = v => Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88;
    const sx = dz(gp.axes[0] || 0), sy = dz(gp.axes[1] || 0);
    // Stick forward (axis up, negative) pushes the nose down; flipped if inverted. Squared for fine control near centre.
    return { roll: Math.sign(sx) * sx * sx, pitch: Math.sign(sy) * sy * sy * (this.invert ? -1 : 1),
      yaw: btn(5) - btn(4), thr: btn(7) - btn(6), brake: btn(1) > 0.5, act: btn(0) > 0.5 };
  }
  update(dt) {
    const k = this.keys, gp = this.readPad();
    let dThr = 0;
    if (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Equal') || k.has('NumpadAdd')) dThr += 1;
    if (k.has('KeyX') || k.has('Minus') || k.has('NumpadSubtract')) dThr -= 1;
    if (gp) dThr += gp.thr;
    this.throttle = Math.min(1, Math.max(0, this.throttle + dThr * dt * 0.8 - this.wheel * 0.05));
    // Boost: still pushing the throttle up once it is all the way open (or holding the Boost button).
    this.boost = this.boostBtn || (this.throttle >= 1 && dThr > 0.5);
    if (this.boostBtn) this.throttle = 1;
    this.wheel = 0;
    // Stick: W / ↑ push (nose down), S / ↓ pull (nose up), unless flipped.
    const push = k.has('KeyW') || k.has('ArrowUp'), pull = k.has('KeyS') || k.has('ArrowDown');
    let wp = this.padY, wr = this.padX, wy = 0;
    if (push !== pull) wp = (pull ? 1 : -1) * (this.invert ? -1 : 1);
    if (k.has('ArrowLeft') || k.has('KeyA')) wr = -1;
    if (k.has('ArrowRight') || k.has('KeyD')) wr = 1;
    if (k.has('KeyQ')) wy = -1;
    if (k.has('KeyE')) wy = 1;
    this.brake = k.has('KeyB') || (k.has('Space') && !this.spark) || !!gp?.brake;
    // Ease the keys so taps make small corrections and holds make big ones; a gamepad stick is used as it is.
    const ease = (cur, want, up, back) => { const r = want === 0 ? back : up; return cur + Math.max(-r * dt, Math.min(r * dt, want - cur)); };
    this.pitch = ease(this.pitch, wp, 2.4, 6); this.roll = ease(this.roll, wr, 3, 8); this.yaw = ease(this.yaw, wy, 3, 8);
    if (gp) {
      if (gp.pitch) this.pitch = gp.pitch;
      if (gp.roll) this.roll = gp.roll;
      if (gp.yaw) this.yaw = gp.yaw;
    }
  }
}
