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
      const fill = count.slice(), list = new (m > 65535 ? Uint32Array : Uint16Array)(count[K * K]);   // a tile with several hand-made places can have more than 65,535 triangles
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

// A tile's two meshes, unpacked when they are asked for (~0.2 ms): whoever makes a few tiles (a worker, the physics) pays for those only. The last ones stay
// unpacked: 240 while the Earth is made, when places all over it are looked at, 72 afterwards (forgetful). All of them would take another 100 MB, in the game and in every worker.
let most = 240; const open = new Set();
export function forgetful() { most = 72; for (const o of open) { if (open.size <= most) break; open.delete(o); o._near = null; } }
class Baked {
  constructor(raw, at, t, kinds) { this.raw = raw; this.from = at; this.t = t; this.kinds = kinds; this._near = null; }
  get near() { if (this._near) { if (last !== this) { open.delete(this); open.add(this); last = this; } return this._near; } open.add(last = this); if (open.size > most) for (const o of open) { open.delete(o); o._near = null; if (o.lent) o.raw = null; break; } return (this._near = this.unpack('near', this.from)); }
  get far() { return this.unpack('far', this.from + bytes(this.t.near, this.kinds)); }   // (asked for once)
  // A worker that stays on for near tiles does without the whole packed file (100 MB): the game lends it the bytes of a tile with each order (view/crew.js), and unpack()
  // throws a Wanted for one it does not have.
  forget() { this.lent = true; this.raw = this._near = null; open.delete(this); if (last === this) last = null; }
  get bytes() { return this.raw.slice(this.from, this.from + bytes(this.t.near, this.kinds) + bytes(this.t.far, this.kinds)); }
  lend(b) { if (this.lent && !this.raw) { this.raw = b; this.from = 0; } }
  unpack(l, o) {
    if (!this.raw) throw new Wanted(this.t.id);
    const raw = this.raw, [nv, nt] = this.t[l], uv = planes(raw, o, nv * 2, 2), idx = planes(raw, o + 4 * nv, nt * 3, 3), at = new Uint8Array(nv * 4); o += 4 * nv + 6 * nt;
    for (let s = 0; s < this.kinds; s++) { for (let i = 0; i < nv; i++) at[4 * i + s] = raw[o + i]; o += nv; }
    return new TileMesh(uv, idx, at);
  }
}
let last = null;
export class Wanted extends Error { constructor(id) { super('the mesh of tile ' + id + ' is not here'); this.id = id; } }
const bytes = ([nv, nt], kinds) => 4 * nv + 6 * nt + kinds * nv;
function planes(raw, o, len, step) {   // byte planes of delta-coded 16-bit numbers
  const a = new Uint16Array(len), hi = o + len; let k = 0;
  for (let s = 0; s < step; s++) { let p = 0; for (let i = s; i < len; i += step, k++) a[i] = p = (p + unzig(raw[o + k] | raw[hi + k] << 8)) & 0xffff; }
  return a;
}

// Unpacks a gzip file into one array of the right size at once (its last four bytes tell how long it is), so the pieces do not pile up beside it.
// The file is poured in by hand: read through a Blob it failed now and then with a "network error", when memory was short or several games were open.
const pour = b => { const a = new Uint8Array(b); let o = 0; return new ReadableStream({ pull(c) { if (o >= a.length) return c.close(); c.enqueue(a.subarray(o, o + 262144)); o += 262144; } }); };
export async function gunzip(buffer) {
  const out = new Uint8Array(new DataView(buffer).getUint32(buffer.byteLength - 4, true)), read = pour(buffer).pipeThrough(new DecompressionStream('gzip')).getReader(); let o = 0;
  for (;;) { const { done, value } = await read.read(); if (done) return out; out.set(value, o); o += value.length; }
}

// Does fn() again, twice at most, when it fails: a line that breaks, a moment without memory.
export async function again(fn, tries = 3) { for (let n = 1; ; n++) try { return await fn(); } catch (e) { if (n >= tries) throw e; await new Promise(r => setTimeout(r, 300 * n)); } }

// Fetches andes.bin. null: there is no such file, for nobody (then plain grids do). If it cannot be read it throws, and whoever asked has to say so: the game and its workers must all
// stand on the same ground, or heights turn into nonsense, planes sink through the runway and the pictures stop (that happened when a worker went on without it).
export const loadTileMeshes = url => again(async () => { const r = await fetch(url); if (r.status === 404) return null; if (!r.ok) throw new Error(`andes.bin: ${r.status}`); return readTileMeshes(await r.arrayBuffer()); });

// Open andes.bin: a Map from tile id to { near, far }.
export async function readTileMeshes(buffer) {
  const raw = await gunzip(buffer);
  const n = raw[0] | raw[1] << 8 | raw[2] << 16 | raw[3] << 24, head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))), out = new Map();
  const kinds = head.v > 1 ? 4 : 3; let o = 4 + n;
  for (const t of head.tiles) { out.set(t.id, new Baked(raw, o, t, kinds)); o += bytes(t.near, kinds) + bytes(t.far, kinds); }
  return out;
}
