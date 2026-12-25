// The flight-path chart: a slice through the world along the flight plane. One drawing from the launch pad to the Moon: it
// zooms out as the trip grows. It shows the air (blue, getting darker with height), where the ship has been (red), and
// where it is going if nothing pushes any more (dashed). Drawn on a canvas a few dozen times a second.
import { R, clamp, smooth } from '../sim/planet.js';
import { OMEGA, spaceOfWorld, moonSpace } from '../sim/celestial.js';
import { LAUNCH } from '../sim/launchSite.js';
import { LOW_ORBIT, SPACE, pointAt } from '../sim/orbit.js';
import { add, cross, dot, len, mul, sub, unit } from '../sim/vec.js';
import { MAPS } from './closeMaps.js';
import { t as tongue } from '../story/lang.js';

const INK = '#3a3330', RED = '#d9483b', CREAM = '#fbf5e6', GOLD = '#ffcf5a', NICE = [50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 20000];
const fmt = h => (h >= 10000 ? (h / 1000).toFixed(0) + ' km' : Math.round(h).toLocaleString('en') + ' m');

export class Chart {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.view = null; this.trail = []; this.eu = null; this.t = 0; this.free = 0; this.flash = 0; }
  reset() { this.view = null; this.trail = []; this.way = []; this.eu = null; this.free = 0; }
  // Chart plane: up on the paper = the pad (seen from the Earth's middle), right = downrange.
  axes(f) {
    const T = f.leg?.top?.(f); if (T) { const n = this.n = f.k.s.n; this.eu = unit(sub(T, mul(n, dot(T, n)))); this.ef = cross(n, this.eu); this.free = 1; return; }
    const s = f.k.s, t = s.t, pad = spaceOfWorld(LAUNCH.dir, t), n = s.n; const short = f.def.chart !== 'orbit' || (!this.free && s.body === 'earth' && len(sub(s.v, mul(cross([0, 0, OMEGA], s.r), 1))) < 90);
    if (short && f.def.chart !== 'orbit') { this.eu = unit(sub(pad, mul(n, dot(pad, n)))); this.free = 0; } else if (!this.eu) this.eu = unit(sub(pad, mul(n, dot(pad, n)))); else { if (f.k.speed > 90) this.free = 1; if (!this.free) this.eu = unit(sub(pad, mul(n, dot(pad, n)))); else this.eu = unit(sub(this.eu, mul(n, dot(this.eu, n)))); }
    this.ef = cross(n, this.eu); this.n = n;
  }
  flat(p) { return [dot(p, this.ef), dot(p, this.eu)]; }
  // A point `later` seconds ahead: near the ground the chart turns with the Earth, so the Earth's turning is taken out.
  ahead(p, later) { if (this.free || !later) return this.flat(p); const a = -OMEGA * later, c = Math.cos(a), s = Math.sin(a); return this.flat([p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]); }

  draw(f, show, dt) {
    const c = this.c, g = this.g, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr); if (!W || !H) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } this.t += dt; this.signs = this.boxes || []; this.boxes = []; const k = f.k, s = k.s; if (show.map && MAPS[show.map.kind]) { this.px = W / c.clientWidth; this.view = null; return MAPS[show.map.kind](this, f, show.map, dt); } this.half = 0; this.nearOn = this.moonOn = false; this.axes(f);
    const me = this.flat(s.r), path = f.path, u = f.def.up, px = W / c.clientWidth; this.px = px;
    // ---- what must fit on the paper
    let x0 = Math.min(me[0], 0), x1 = Math.max(me[0], 0), y0 = R - 20, y1 = Math.max(me[1], R + 60); const see = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    const orbit = path?.kind === 'orbit' && path.el && s.body === 'earth', wide = orbit || (path?.kind === 'fall' && f.def.chart === 'orbit' && (path.apex > SPACE + 100 || this.free));
    if (wide) { const top = Math.max(R + LOW_ORBIT + 200, orbit && isFinite(path.el.ra) ? Math.min(path.el.ra, 60000) : 0); see(-top, 0); see(top, 0); see(0, top); see(0, -top); }
    else { for (const m of show.marks || []) see(0, R + (m.to || m.h) * 1.06); for (const q of u?.clouds || []) { see(q.x - q.r, R + q.h); see(q.x + q.r, R + q.h + q.r); } if (path?.pts) { const n = path.pts.length; for (let i = 0; i < n; i += 3) see(...this.ahead(path.pts[i], path.ts?.[i] || 0)); see(0, R + path.apex * 1.08); } if (u?.clouds) { see(-230, R); see(230, R); } }
    const padX = (x1 - x0) * 0.07 + 24, padY = (y1 - y0) * 0.05; let vw = x1 - x0 + padX * 2, vh = y1 - y0 + padY * 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; const sc = Math.min(W / vw, H / vh), want = { cx, cy: wide ? cy : y0 - padY + H / sc / 2, z: Math.log(sc) };
    if (!this.view) this.view = { ...want }; const e = 1 - Math.exp(-dt * 2.6), v = this.view; v.z += (want.z - v.z) * e; v.cx += (want.cx - v.cx) * e; v.cy += (want.cy - v.cy) * e; const S = Math.exp(v.z), X = x => W / 2 + (x - v.cx) * S, Y = y => H / 2 - (y - v.cy) * S; this.X = X; this.Y = Y; this.S = S;
    // ---- air and space
    const ox = X(0), oy = Y(0), rr = h => Math.max(0, (R + h) * S); g.setTransform(1, 0, 0, 1, 0, 0); const sky = g.createRadialGradient(ox, oy, rr(0), ox, oy, rr(1.5 * SPACE)); [[0, '#cfeaf6'], [0.2, '#a5d4ef'], [0.45, '#5f9fd8'], [0.667, '#274a86'], [0.7, '#182a55'], [1, '#111a38']].forEach(([a, b]) => sky.addColorStop(a, b)); g.fillStyle = sky; g.fillRect(0, 0, W, H); this.stars(W, H, S, rr(SPACE), ox, oy);
    this.world(f, S, ox, oy, rr(0)); if (u?.up !== false) this.rulers(f, show, W, H, S, ox, oy, wide);
    // ---- where it has been
    const last = this.trail[this.trail.length - 1]; if (!s.clamp) { const p = this.free ? s.r : null, q = p ? me : me; if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > (wide ? 40 : 6)) { this.trail.push([q[0], q[1], s.t]); if (this.trail.length > 900) this.trail.splice(0, 200); } }
    if (this.trail.length > 1 && !(orbit && path.el.rp > R + 0.9 * SPACE)) { g.beginPath(); this.trail.forEach((q, i) => (i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1])))); g.lineTo(X(me[0]), Y(me[1])); g.lineJoin = 'round'; g.strokeStyle = 'rgba(58,51,48,.45)'; g.lineWidth = 5 * px; g.stroke(); g.strokeStyle = '#ff6a55'; g.lineWidth = 3 * px; g.stroke(); }
    // ---- where it is going
    this.marked = !!show.markers?.length; if (path && !s.landed) this.path(f, path, orbit); if (show.zone && wide) { const q = this.flat(mul(spaceOfWorld(show.zone.dir, show.zone.t), R)), x = X(q[0]), y = Y(q[1]); g.lineWidth = 3 * px; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 5 * px, 0, 7); g.stroke(); g.setLineDash([4 * px, 4 * px]); g.strokeStyle = RED; g.stroke(); g.setLineDash([]); this.tag(x + 9 * px, y - 5 * px, 'Land here', '#4f9a45', W); } if (show.ghost) this.ghost(f, show.ghost); for (const m of show.markers || []) this.marker(m);
    if (u?.hoop && !wide) { const a = u.hoop.x / R, x = X(Math.sin(a) * (R + u.hoop.h)), y = Y(Math.cos(a) * (R + u.hoop.h)), w = Math.max(8.5 * px, u.hoop.r * S); for (const [c2, l] of [[INK, 5], [f.m.hoop === 'hit' ? '#8bea6a' : GOLD, 2.8]]) { g.beginPath(); g.ellipse(x, y, w, w * 0.42, 0, 0, 7); g.strokeStyle = c2; g.lineWidth = l * px; g.stroke(); } }
    this.ship(f, X(me[0]), Y(me[1])); if (this.flash > 0) { this.flash -= dt * 2.2; g.fillStyle = `rgba(255,255,255,${Math.max(0, this.flash) * 0.7})`; g.fillRect(0, 0, W, H); }
  }

  stars(W, H, S, r1, ox, oy) { const g = this.g; g.fillStyle = 'rgba(255,250,230,.8)'; for (let i = 0; i < 70; i++) { const x = (Math.sin(i * 127.1) * 43758.5) % 1, y = (Math.sin(i * 311.7) * 23421.6) % 1, sx = Math.abs(x) * W, sy = Math.abs(y) * H, d = Math.hypot(sx - ox, sy - oy); if (d < r1 * 1.004) continue; const q = (0.6 + (i % 5) * 0.16) * this.px; g.fillRect(sx, sy, q, q); } }
  // Ground and sea.
  world(f, S, ox, oy, r0) {
    const g = this.g, px = this.px; g.save(); g.beginPath(); g.arc(ox, oy, r0, 0, 7); g.fillStyle = '#5aa7cf'; g.fill(); g.clip();
    if (r0 < 60 * this.c.height) {   // land, turning with the Earth: a few patches, and the coast by the pad
      const pad = spaceOfWorld(LAUNCH.dir, f.k.s.t), q = this.flat(pad), a0 = Math.atan2(q[0], q[1]); g.fillStyle = '#8fc266'; for (const [a, w, d] of [[-0.42, 0.44, 0.24], [1.35, 0.5, 0.2], [2.35, 0.3, 0.14], [3.5, 0.55, 0.26], [4.7, 0.3, 0.16]]) { g.beginPath(); for (let i = 0; i <= 24; i++) { const t = i / 24 * 2 - 1, A = a0 + a + t * w, rr = r0 * 1.01; i ? g.lineTo(ox + Math.sin(A) * rr, oy - Math.cos(A) * rr) : g.moveTo(ox + Math.sin(A) * rr, oy - Math.cos(A) * rr); } for (let i = 24; i >= 0; i--) { const t = i / 24 * 2 - 1, A = a0 + a + t * w * 0.96, rr = r0 * (1 - d * Math.sqrt(Math.max(0, 1 - t * t)) * (0.86 + 0.14 * Math.sin(i * 1.9 + a * 5))); g.lineTo(ox + Math.sin(A) * rr, oy - Math.cos(A) * rr); } g.closePath(); g.fill(); }
      const grd = g.createRadialGradient(ox - r0 * 0.35, oy - r0 * 0.4, r0 * 0.1, ox, oy, r0); grd.addColorStop(0, 'rgba(255,255,255,.18)'); grd.addColorStop(0.7, 'rgba(255,255,255,0)'); grd.addColorStop(1, 'rgba(20,40,80,.22)'); g.fillStyle = grd; g.fillRect(ox - r0, oy - r0, r0 * 2, r0 * 2);
    } else { const xc = this.X(100); g.fillStyle = '#8fc266'; g.fillRect(0, 0, xc, this.c.height); g.fillStyle = '#e8d8a2'; g.fillRect(xc - 5 * px, 0, 9 * px, this.c.height); }
    g.restore(); g.beginPath(); g.arc(ox, oy, r0, 0, 7); g.strokeStyle = INK; g.lineWidth = 2 * px; g.stroke();
    const p = this.flat(mul(spaceOfWorld(LAUNCH.dir, f.k.s.t), R + 2)), a = Math.atan2(p[0], p[1]); g.save(); g.translate(this.X(p[0]), this.Y(p[1])); g.rotate(a); const w = clamp(7 * S, 3.2 * px, 9 * px); g.fillStyle = '#cfc8ba'; g.strokeStyle = INK; g.lineWidth = 1.4 * px; g.beginPath(); g.rect(-w, -w * 0.45, w * 2, w * 0.5); g.fill(); g.stroke(); g.fillStyle = RED; g.fillRect(-w * 0.9, -w * 1.9, w * 0.4, w * 1.5); g.restore();
  }
  // Height lines, goals, clouds, wind.
  rulers(f, show, W, H, S, ox, oy, wide) {
    const g = this.g, px = this.px, u = f.def.up, arc = (h, col, w, dash) => { g.beginPath(); g.arc(ox, oy, (R + h) * S, 0, 7); g.strokeStyle = col; g.lineWidth = w * px; g.setLineDash(dash ? dash.map(d => d * px) : []); g.stroke(); g.setLineDash([]); }; g.font = `600 ${11 * px}px Fredoka, sans-serif`; g.textBaseline = 'alphabetic';
    if (wide) { arc(SPACE, 'rgba(255,255,255,.55)', 1.2, [3, 4]); return; }
    const top = this.view.cy - R + H / S / 2, step = NICE.find(n => top / n <= 5) || 1000; g.textAlign = 'left'; for (let h = step; h < top; h += step) { if ((show.marks || []).some(m => Math.abs(m.h - h) < step * 0.22 || (m.to && Math.abs(m.to - h) < step * 0.22))) continue; arc(h, 'rgba(255,255,255,.28)', 1, [2, 5]); const y = this.Y(R + h) - 3 * px, w = g.measureText(fmt(h)).width + 5 * px; if (this.signs.some(b => b[0] < w + 3 * px && b[1] < y + 3 * px && b[3] > y - 10 * px)) continue; /* a sign stands there */ g.fillStyle = 'rgba(255,255,255,.78)'; g.fillText(fmt(h), 5 * px, y); }
    for (const m of show.marks || []) {
      const y = this.Y(R + m.h); if (m.to) { const y2 = this.Y(R + m.to); g.fillStyle = m.wind ? 'rgba(255,255,255,.30)' : 'rgba(120,210,110,.42)'; g.fillRect(0, y2, W, y - y2); if (m.wind) { g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2 * px; for (let j = 0; j < 3; j++) for (let i = -1; i < 4; i++) { const x = ((i * 74 + j * 31 + this.t * 46) % 296) * px, yy = y2 + (y - y2) * (j + 0.5) / 3; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + 34 * px, yy); g.lineTo(x + 28 * px, yy - 4 * px); g.moveTo(x + 34 * px, yy); g.lineTo(x + 28 * px, yy + 4 * px); g.stroke(); } } }
      else arc(m.h, m.dim ? 'rgba(255,255,255,.7)' : GOLD, m.dim ? 1.4 : 2.4, m.dim ? [4, 4] : null); const label = m.to ? W < 200 * px ? `${Math.round(m.h)}–${fmt(m.to)}` : `${fmt(m.h)} to ${fmt(m.to)}` : fmt(m.h); this.tag(6 * px, y - 5 * px, `${label} · ${m.label}`, m.dim ? 'rgba(20,30,60,.55)' : m.wind ? '#3c6fa0' : '#8a5a10', W);
    }
    for (const c of u?.clouds || []) this.cloud(c, f); if (f.id === 'm4') { g.strokeStyle = GOLD; g.lineWidth = 4 * px; g.beginPath(); g.moveTo(this.X(-200), this.Y(R + 1)); g.lineTo(this.X(200), this.Y(R + 1)); g.stroke(); }
  }
  // A small label. On a small chart only the part before the dot stays ("1,000 m · The air ends here"), and long ones take two lines.
  tag(x, y, text, bg, W) {
    text = text.split(' · ').map(tongue).join(' · '); const g = this.g, px = this.px, room = W - 14 * px, wide = t => g.measureText(t).width; g.font = `600 ${11 * px}px Fredoka, sans-serif`; g.textAlign = 'left'; if (wide(text) > room) text = text.split(' · ')[0];
    const lines = ['']; for (const t of text.split(' ')) { const l = lines[lines.length - 1], n = l ? `${l} ${t}` : t; if (l && wide(n) > room) lines.push(t); else lines[lines.length - 1] = n; }
    const w = Math.max(...lines.map(wide)), h = 12.5 * px, n = lines.length - 1; if (x + w + 8 * px > W) x = W - w - 9 * px; if (x < 3 * px) x = 3 * px; if (n) y = Math.min(y, this.c.height - n * h - 5 * px);
    this.boxes?.push([x - 3 * px, y - 11 * px, x + w + 4 * px, y + 4 * px + n * h]); g.fillStyle = bg; g.beginPath(); g.roundRect(x - 3 * px, y - 11 * px, w + 7 * px, 15 * px + n * h, 3 * px); g.fill(); g.fillStyle = '#fff'; lines.forEach((s, i) => g.fillText(s, x, y + i * h));
  }
  cloud(c, f) {
    const g = this.g, x = this.X(c.x), y = this.Y(R + c.h), r = c.r * this.S, hit = c.hitT !== undefined && this.t - c.hitT < 0.6; g.fillStyle = hit ? '#fff2a8' : '#5b6478'; g.strokeStyle = '#2c3346'; g.lineWidth = 1.6 * this.px; g.beginPath(); for (const [a, b, q] of [[-0.55, 0.12, 0.44], [0, -0.16, 0.56], [0.52, 0.08, 0.46], [0.05, 0.2, 0.48]]) { g.moveTo(x + (a + q) * r, y + b * r * 0.72 / 0.72); g.arc(x + a * r, y + b * r, q * r, 0, 7); } g.stroke(); g.fill();
    g.fillStyle = GOLD; g.beginPath(); const b = r * 0.5; g.moveTo(x + b * 0.15, y - b * 0.5); g.lineTo(x - b * 0.3, y + b * 0.2); g.lineTo(x, y + b * 0.16); g.lineTo(x - b * 0.12, y + b * 0.75); g.lineTo(x + b * 0.36, y - b * 0.06); g.lineTo(x + b * 0.06, y - b * 0.04); g.closePath(); g.fill();
  }
  dashes(col = '#fff') { const g = this.g, px = this.px; g.setLineDash([]); g.strokeStyle = 'rgba(20,30,60,.35)'; g.lineWidth = 4.4 * px; g.stroke(); g.setLineDash([6 * px, 5 * px]); g.lineDashOffset = -this.t * 16 * px; g.strokeStyle = col; g.lineWidth = 2.3 * px; g.stroke(); g.setLineDash([]); }
  path(f, p, orbit) {
    const g = this.g, X = this.X, Y = this.Y; if (orbit) return this.orbit(f, p.el); if (!p.pts || p.pts.length < 2) return; g.beginPath(); p.pts.forEach((q, i) => { const a = this.ahead(q, p.ts?.[i] || 0); i ? g.lineTo(X(a[0]), Y(a[1])) : g.moveTo(X(a[0]), Y(a[1])); }); this.dashes();
    if (p.apexT > 0.6 && !this.marked) { const a = this.ahead(p.apexR, p.apexT), me = this.flat(f.k.s.r), x = X(a[0]), y = Y(a[1]); if (Math.hypot(x - X(me[0]), y - Y(me[1])) > 24 * this.px) this.flag(x, y, fmt(p.apex), 'top'); } if (p.hit && f.def.chart !== 'orbit') { const a = this.ahead(p.pts[p.pts.length - 1], p.hit); this.cross(X(a[0]), Y(a[1])); }
  }
  orbit(f, el) {
    const g = this.g, N = 128, k = f.k; g.beginPath(); if (el.e < 1) for (let i = 0; i <= N; i++) { const a = this.flat(pointAt(el, i / N * Math.PI * 2)); i ? g.lineTo(this.X(a[0]), this.Y(a[1])) : g.moveTo(this.X(a[0]), this.Y(a[1])); } else { const lim = Math.acos(-1 / el.e) * 0.96; for (let i = 0; i <= N; i++) { const a = this.flat(pointAt(el, -lim + 2 * lim * i / N)); i ? g.lineTo(this.X(a[0]), this.Y(a[1])) : g.moveTo(this.X(a[0]), this.Y(a[1])); } }
    const ok = el.rp > R + SPACE; this.dashes(ok ? '#9ff08a' : '#fff'); if (el.e > 0.002) { const lo = this.flat(pointAt(el, 0)), hi = el.e < 1 ? this.flat(pointAt(el, Math.PI)) : null; if (hi) this.flag(this.X(hi[0]), this.Y(hi[1]), fmt(el.ra - R), 'high'); this.flag(this.X(lo[0]), this.Y(lo[1]), el.rp > R - 50 ? fmt(el.rp - R) : 'ground', 'low', ok ? '#4f9a45' : RED); }
  }
  flag(x, y, text, kind, col = '#2f6fae') { const g = this.g, px = this.px, W = this.c.width, H = this.c.height; x = clamp(x, 10 * px, W - 10 * px); y = clamp(y, 20 * px, H - 8 * px); g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.5 * px; g.beginPath(); g.arc(x, y, 3.4 * px, 0, 7); g.fill(); g.stroke(); const t = kind === 'top' ? text : `${kind} ${text}`; g.font = `600 ${11 * px}px Fredoka, sans-serif`; const w = g.measureText(t).width, down = y < 34 * px || kind === 'low' && y > this.Y(0); this.tag(clamp(x - w / 2, 4 * px, W - w - 8 * px), down ? y + 19 * px : y - 9 * px, t, col, W); }
  cross(x, y) { const g = this.g, q = 4.5 * this.px; g.strokeStyle = RED; g.lineWidth = 3 * this.px; g.beginPath(); g.moveTo(x - q, y - q); g.lineTo(x + q, y + q); g.moveTo(x + q, y - q); g.lineTo(x - q, y + q); g.stroke(); }
  marker(m) { const g = this.g, a = this.flat(m.r), x = this.X(a[0]), y = this.Y(a[1]), px = this.px, q = (7 + Math.sin(this.t * 5) * 1.5) * px; g.strokeStyle = GOLD; g.lineWidth = 3 * px; g.beginPath(); g.arc(x, y, q, 0, 7); g.stroke(); if (m.label) this.tag(x + 11 * px, y + 4 * px, m.label, '#8a5a10', this.c.width); }
  // What "straight up" would do: a ghost rocket that rises and falls back (Mission 8, before the launch).
  ghost(f, gh) { const g = this.g, px = this.px, T = 7, t = (this.t % (T + 1.2)) / T, h = R + (LOW_ORBIT - 100) * (1 - (2 * Math.min(1, t) - 1) ** 2), x = this.X(0), y = this.Y(h); g.beginPath(); g.moveTo(this.X(0), this.Y(R)); g.lineTo(this.X(0), this.Y(R + LOW_ORBIT - 100)); this.dashes('rgba(255,255,255,.65)'); this.icon(x, y, t < 0.5 ? 0 : Math.PI, 1.15, 0.75); this.tag(x + 12 * px, y, gh, 'rgba(20,30,60,.6)', this.c.width); }
  ship(f, x, y) { const k = f.k, n = k.nose, a = Math.atan2(dot(n, this.ef), dot(n, this.eu)), W = this.c.width, H = this.c.height, px = this.px; if (k.s.on && Math.sin(this.t * 30) > -0.4) { const g = this.g; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = GOLD; g.beginPath(); g.moveTo(-3 * px, 8 * px); g.lineTo(0, 17 * px); g.lineTo(3 * px, 8 * px); g.fill(); g.restore(); } this.icon(clamp(x, 6 * px, W - 6 * px), clamp(y, 8 * px, H - 8 * px), a, 1.25, 1, k.s.chute || k.s.drogue > 0.5 ? k.s.chute?.open > 0.2 ? 2 : 1 : 0); }
  icon(x, y, a, s = 1, alpha = 1, chute = 0) {
    const g = this.g, q = s * this.px, [paint, trim] = this.wear || [RED, CREAM]; g.save(); g.globalAlpha = alpha; g.translate(x, y); if (chute) { g.strokeStyle = CREAM; g.lineWidth = 1.2 * q; const w = chute > 1 ? 9 : 4; g.beginPath(); g.moveTo(-w * q, -17 * q); g.lineTo(0, -6 * q); g.lineTo(w * q, -17 * q); g.stroke(); g.fillStyle = paint; g.beginPath(); g.arc(0, -17 * q, w * q, Math.PI, 0); g.closePath(); g.fill(); } g.rotate(a); g.strokeStyle = INK; g.lineWidth = 1.5 * q; g.lineJoin = 'round'; g.fillStyle = paint; g.beginPath(); g.moveTo(-3.4 * q, 3 * q); g.lineTo(-6.6 * q, 8.5 * q); g.lineTo(6.6 * q, 8.5 * q); g.lineTo(3.4 * q, 3 * q); g.closePath(); g.stroke(); g.fill();
    g.fillStyle = trim; g.beginPath(); g.moveTo(-3.4 * q, 7 * q); g.lineTo(-3.4 * q, -3 * q); g.quadraticCurveTo(-3 * q, -8 * q, 0, -11 * q); g.quadraticCurveTo(3 * q, -8 * q, 3.4 * q, -3 * q); g.lineTo(3.4 * q, 7 * q); g.closePath(); g.stroke(); g.fill(); g.fillStyle = paint; g.beginPath(); g.moveTo(-2.7 * q, -6 * q); g.quadraticCurveTo(-1.6 * q, -9.4 * q, 0, -11 * q); g.quadraticCurveTo(1.6 * q, -9.4 * q, 2.7 * q, -6 * q); g.closePath(); g.fill(); g.fillStyle = '#6fb6e6'; g.beginPath(); g.arc(0, -1.5 * q, 1.5 * q, 0, 7); g.fill(); g.restore();
  }
}
export { fmt };
