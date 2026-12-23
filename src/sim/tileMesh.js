// Irregular ground meshes for the mountain tiles of the Andes, baked by tools/terrain/bake.mjs into
// assets/terrain/andes.bin: triangles whose edges run along the crests and gullies, so a peak keeps its point and a wall
// its flat faces. The file holds places on the tile (u, v) and shading bytes; the heights come from the game's own height
// field. Physics, drawing and placing things all read the same mesh (tiles.js). No three.js here.
const unzig = z => (z >>> 1) ^ -(z & 1);

export class TileMesh {
  constructor(uv, idx, at) {
    this.n = uv.length / 2; this.uv = uv; this.idx = idx;
    this.at = at;                       // 4 bytes each: sky seen (255 all), crest (> 128) or gully, close under a wall, how tall the rock is (half metres)
    this.cells = null;
  }
  u(v) { return this.uv[2 * v] / 65535; }
  v(v) { return this.uv[2 * v + 1] / 65535; }
  // Vertices along each side of the tile (v = 0, v = 1, u = 0, u = 1), in order.
  get sides() {
    if (this._s) return this._s;
    const s = [[], [], [], []], uv = this.uv;
    for (let k = 0; k < this.n; k++) { const a = uv[2 * k], b = uv[2 * k + 1]; if (b === 0) s[0].push(k); if (b === 65535) s[1].push(k); if (a === 0) s[2].push(k); if (a === 65535) s[3].push(k); }
    s.forEach((l, i) => l.sort((p, q) => uv[2 * p + (i > 1 ? 1 : 0)] - uv[2 * q + (i > 1 ? 1 : 0)]));
    return (this._s = s);
  }
  // The triangle under (u, v) in 0..1: writes its corners and weights to out [a, b, c, wa, wb, wc].
  find(u, v, out) {
    const K = 72, uv = this.uv, idx = this.idx, X = u * 65535, Y = v * 65535;
    if (!this.cells) {   // which triangles touch each square of a K × K grid
      const count = new Uint32Array(K * K + 1), m = idx.length / 3, box = new Uint8Array(m * 4), q = K / 65536;
      for (let t = 0; t < m; t++) {
        const a = idx[3 * t] * 2, b = idx[3 * t + 1] * 2, c = idx[3 * t + 2] * 2;
        box[4 * t] = Math.min(uv[a], uv[b], uv[c]) * q; box[4 * t + 1] = Math.max(uv[a], uv[b], uv[c]) * q; box[4 * t + 2] = Math.min(uv[a + 1], uv[b + 1], uv[c + 1]) * q; box[4 * t + 3] = Math.max(uv[a + 1], uv[b + 1], uv[c + 1]) * q;
        for (let j = box[4 * t + 2]; j <= box[4 * t + 3]; j++) for (let i = box[4 * t]; i <= box[4 * t + 1]; i++) count[j * K + i + 1]++;
      }
      for (let i = 0; i < K * K; i++) count[i + 1] += count[i];
      const fill = count.slice(), list = new Uint16Array(count[K * K]);
      for (let t = 0; t < m; t++) for (let j = box[4 * t + 2]; j <= box[4 * t + 3]; j++) for (let i = box[4 * t]; i <= box[4 * t + 1]; i++) list[fill[j * K + i]++] = t;
      this.cells = { start: count, list };
    }
    const { start, list } = this.cells, cell = Math.min(K - 1, Math.max(0, Math.floor(v * K))) * K + Math.min(K - 1, Math.max(0, Math.floor(u * K)));
    let best = -1e9;
    for (let q = start[cell]; q < start[cell + 1]; q++) {
      const t = list[q] * 3, a = idx[t], b = idx[t + 1], c = idx[t + 2], ax = uv[2 * a], ay = uv[2 * a + 1], bx = uv[2 * b] - ax, by = uv[2 * b + 1] - ay, cx = uv[2 * c] - ax, cy = uv[2 * c + 1] - ay, px = X - ax, py = Y - ay;
      const det = bx * cy - by * cx || 1e-9, wb = (px * cy - py * cx) / det, wc = (bx * py - by * px) / det, wa = 1 - wb - wc, low = Math.min(wa, wb, wc);
      if (low > best) { best = low; out[0] = a; out[1] = b; out[2] = c; out[3] = wa; out[4] = wb; out[5] = wc; if (low >= 0) break; }
    }
    return out;
  }
}

// Unpack andes.bin: a Map from tile id to { near, far }.
export async function readTileMeshes(buffer) {
  const raw = new Uint8Array(await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n = raw[0] | raw[1] << 8 | raw[2] << 16 | raw[3] << 24, head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))), out = new Map();
  let o = 4 + n;
  const planes = (len, step) => {   // byte planes of delta-coded 16-bit numbers
    const a = new Uint16Array(len), hi = o + len; let k = 0;
    for (let s = 0; s < step; s++) { let p = 0; for (let i = s; i < len; i += step, k++) a[i] = p = (p + unzig(raw[o + k] | raw[hi + k] << 8)) & 0xffff; }
    o += 2 * len; return a;
  };
  for (const t of head.tiles) {
    const e = {};
    for (const l of ['near', 'far']) {
      const [nv, nt] = t[l], uv = planes(nv * 2, 2), idx = planes(nt * 3, 3), at = new Uint8Array(nv * 4), kinds = head.v > 1 ? 4 : 3;
      for (let s = 0; s < kinds; s++) { for (let i = 0; i < nv; i++) at[4 * i + s] = raw[o + i]; o += nv; }
      e[l] = new TileMesh(uv, idx, at);
    }
    out.set(t.id, e);
  }
  return out;
}
