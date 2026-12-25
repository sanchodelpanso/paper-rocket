// Brush textures, painted in code when the anime look is first switched on (no image files).
import * as THREE from 'three';
import { rng } from '../view/toy.js';

function sheet(S, draw) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); draw(g, S);
  return g.getImageData(0, 0, S, S).data;
}
// Draw something at (x, y) and again across the edges it touches, so the sheet tiles.
const tiled = (g, S, x, y, r, f) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) { g.save(); g.translate(x + dx, y + dy); f(g); g.restore(); } };
const grey = (v, a) => `rgba(${v},${v},${v},${a})`;

// One brush mark: a few parallel bristle lines, slightly bent, with ragged ends.
function mark(g, L, W, v, a, r) {
  const n = Math.max(3, Math.round(W / 1.6)), bend = (r() - 0.5) * L * 0.25;
  for (let i = 0; i < n; i++) {
    const y = (i / (n - 1) - 0.5) * W, x0 = -L / 2 + r() * L * 0.18, x1 = L / 2 - r() * L * 0.25;
    g.strokeStyle = grey(Math.max(0, Math.min(255, v + (r() - 0.5) * 36)), a * (0.6 + 0.4 * r())); g.lineWidth = W / n * 1.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(0, y + bend, x1, y + (r() - 0.5) * 2); g.stroke();
  }
}

// r: short dabs every which way · g: long strokes along x · b: blotches with hard edges · a: dry-brush grain.
export function brushTexture(S = 512) {
  const r = rng(11);
  const dabs = sheet(S, g => { for (let i = 0; i < 1500; i++) { const L = 18 + r() * 46, W = 6 + r() * 15, v = 128 + (r() - 0.5) * 200; tiled(g, S, r() * S, r() * S, L, c => { c.rotate((r() - 0.5) * 2.4); mark(c, L, W, v, 0.34, rng(i + 1)); }); } });
  const long = sheet(S, g => { for (let i = 0; i < 1100; i++) { const L = 70 + r() * 190, W = 2.5 + r() * 9, v = 128 + (r() - 0.5) * 230, x = r() * S, y = r() * S, t = (r() - 0.5) * 0.09; tiled(g, S, x, y, L, c => { c.rotate(t); mark(c, L, W, v, 0.36, rng(i + 9001)); }); } });
  const blot = sheet(S, g => {
    for (let i = 0; i < 260; i++) {
      const R0 = 14 + r() * 52, v = r() < 0.5 ? 60 + r() * 50 : 150 + r() * 60, n = 11, k = Array.from({ length: n }, () => 0.6 + r() * 0.6), x = r() * S, y = r() * S, st = 0.45 + r() * 0.4, a0 = r() * 3;
      tiled(g, S, x, y, R0 * 1.6, c => {
        c.rotate(a0); c.scale(1, st); c.fillStyle = grey(v, 0.5); c.beginPath();
        for (let j = 0; j <= n; j++) { const a = j / n * 6.2832, b = (j - 0.5) / n * 6.2832, q = R0 * k[j % n], m = R0 * (k[j % n] + k[(j + n - 1) % n]) * 0.62; j ? c.quadraticCurveTo(Math.cos(b) * m, Math.sin(b) * m, Math.cos(a) * q, Math.sin(a) * q) : c.moveTo(q, 0); }
        c.fill();
      });
    }
  });
  const grain = sheet(S, g => { for (let i = 0; i < 9000; i++) { const v = 128 + (r() - 0.5) * 250; g.fillStyle = grey(v, 0.35); g.fillRect(r() * S, r() * S, 1 + r() * 5, 1 + r() * 1.5); } });
  const out = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { out[4 * i] = dabs[4 * i]; out[4 * i + 1] = long[4 * i]; out[4 * i + 2] = blot[4 * i]; out[4 * i + 3] = grain[4 * i]; }
  // Stretch each sheet to an even spread around the middle, so the dials mean the same for all four.
  for (let ch = 0; ch < 4; ch++) {
    let m = 0, d = 0; for (let i = ch; i < out.length; i += 4) m += out[i]; m /= S * S;
    for (let i = ch; i < out.length; i += 4) d += (out[i] - m) ** 2; d = Math.sqrt(d / (S * S)) || 1;
    for (let i = ch; i < out.length; i += 4) out[i] = Math.max(0, Math.min(255, 128 + (out[i] - m) / d * 46));
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Leaf clumps, 2 × 2 on a sheet: r = light and dark leaves, a = shape (scalloped, with a few loose leaves). The last one
// is a spray of needles for conifers.
export function leafTexture(S = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }), H = S / 2, r = rng(23);
  for (let k = 0; k < 4; k++) {
    g.save(); g.beginPath(); g.rect((k % 2) * H, Math.floor(k / 2) * H, H, H); g.clip(); g.translate((k % 2 + 0.5) * H, (Math.floor(k / 2) + 0.5) * H);
    if (k < 3) {
      const n = 150;
      for (let i = 0; i < n; i++) {
        // Outer leaves first, inner ones over them; leaves toward the top are lighter.
        const t = 1 - i / n, a = r() * 6.2832, d = H * 0.36 * Math.sqrt(t) * (0.75 + 0.35 * r()), x = Math.cos(a) * d, y = Math.sin(a) * d * 0.92, s = H * (0.055 + r() * 0.05);
        const v = 128 - y / H * 130 + (r() - 0.5) * 95;
        g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.6); g.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
        g.beginPath(); g.ellipse(0, 0, s * 1.25, s * 0.8, 0, 0, 6.2832); g.fill(); g.restore();
      }
    } else {
      for (let i = 0; i < 210; i++) {
        const a = Math.PI / 2 + (r() - 0.5) * 2.6, L = H * (0.2 + r() * 0.24), x = (r() - 0.5) * H * 0.42, y = -H * 0.2 + r() * H * 0.2, v = 110 + r() * 110 - i * 0.1;
        g.strokeStyle = `rgb(${v | 0},${v | 0},${v | 0})`; g.lineWidth = H * 0.028; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L * 0.9); g.stroke();
      }
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.premultiplyAlpha = false;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  return t;
}
