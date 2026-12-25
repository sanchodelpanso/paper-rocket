// When and where lightning strikes in a storm. One conductor for all its clouds, because of the children who play this: light that flickers can set off a
// seizure in some of them. The rule for screens says never more than three flashes in a second; here it is one strike at a time, REST seconds apart at least,
// and light that swells up and dies away instead of switching on and off. tools/lightning.mjs measures it: run it after changing a number here.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const REST = 2.4, LONG = 3.6, LASTS = 1.9;   // the shortest rest between two strikes · how much longer it may be · how long one is seen (s)

// How bright a strike is, `a` seconds after it began. glow: the cloud round it and the bolt, a swell and a weaker one after it · sheet: sky, air and sea, one slow swell
export const glow = a => (a < 0 || a > LASTS ? 0 : Math.max(smooth(0, 0.13, a) * Math.exp(-Math.max(0, a - 0.13) * 2.7), 0.62 * smooth(0.40, 0.62, a) * Math.exp(-Math.max(0, a - 0.62) * 3.4)) * (1 - smooth(1.4, LASTS, a)));
export const sheet = a => (a < 0 || a > LASTS ? 0 : smooth(0, 0.26, a) * Math.exp(-Math.max(0, a - 0.26) * 2.4) * (1 - smooth(1.3, LASTS, a)));

export class Lightning {
  // r: chances · n: how many clouds there are
  constructor(r, n) { this.r = r; this.n = n; this.i = -1; this.at = -99; this.next = null; this.count = 0; }
  // Once a frame. t: seconds · want(i): how much cloud i would like the next strike (0: not at all), for instance the nearer the more. Returns true when one begins; it stands in cloud `i`, and is number `count`.
  step(t, want) {
    if (this.next == null || t < this.at - 0.01 || t > this.next + 5) { this.at = -99; this.next = t + 0.6 + this.r() * 1.5; }   // the clock was set, or this is the start
    if (t < this.next) return false;
    let sum = 0; const w = Array.from({ length: this.n }, (_, i) => { const k = Math.max(0, want(i)) * (i === this.i ? 0.25 : 1); sum += k; return k; });
    if (!sum) { this.next = t + 0.5; return false; }
    let x = this.r() * sum, i = 0; while (i < this.n - 1 && (x -= w[i]) > 0) i++; return this.strike(t, i);
  }
  // Now, in cloud i (someone has flown into it), unless the last one is hardly over.
  strike(t, i) { if (t - this.at < REST && t >= this.at) return false; this.i = i; this.at = t; this.count++; this.next = t + REST + LONG * this.r() * this.r(); return true; }
  age(t) { return t - this.at; }
}
