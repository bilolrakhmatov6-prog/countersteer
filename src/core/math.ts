/** Small deterministic math toolkit shared by simulation, world generation and rendering. */
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach. */
export const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const TAU = Math.PI * 2;

export type Rng = () => number;
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hash2(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const PERM = new Uint8Array(1024), GX = new Float64Array(256), GY = new Float64Array(256);
{ const r = rng(1337), p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 1024; i++) PERM[i] = p[i & 255]; for (let i = 0; i < 256; i++) { GX[i] = Math.cos(i / 256 * TAU); GY[i] = Math.sin(i / 256 * TAU); } }
/** Gradient noise, roughly -1..1 (table driven: world generation calls this tens of millions of times). */
export function noise2(x: number, y: number, s = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const X = (xi + s * 37) & 255, Y = (yi + s * 91) & 255, a = PERM[X] + Y, b = PERM[X + 1] + Y, g0 = PERM[a], g1 = PERM[b], g2 = PERM[a + 1], g3 = PERM[b + 1];
  const p = GX[g0] * xf + GY[g0] * yf, q = GX[g1] * (xf - 1) + GY[g1] * yf, r = GX[g2] * xf + GY[g2] * (yf - 1), t = GX[g3] * (xf - 1) + GY[g3] * (yf - 1), m = p + (q - p) * u, n = r + (t - r) * u;
  return 1.5 * (m + (n - m) * v);
}
export function fbm(x: number, y: number, oct: number, s = 0): number {
  let a = 0.5, f = 1, r = 0;
  for (let i = 0; i < oct; i++) { r += a * noise2(x * f, y * f, s + i); a *= 0.5; f *= 2.03; }
  return r;
}
export function ridged(x: number, y: number, oct: number, s = 0): number {
  let a = 0.5, f = 1, r = 0;
  for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(noise2(x * f, y * f, s + i)); r += a * n * n; a *= 0.5; f *= 2.1; }
  return r;
}

export type P2 = { x: number; z: number };
export type P3 = { x: number; y: number; z: number };

/** Catmull-Rom spline resampled at (almost) constant arc length. */
export class Path {
  pts: P2[] = []; tan: P2[] = []; curv: number[] = []; length = 0; step = 1;
  constructor(ctrl: P2[], public closed: boolean, step = 1) {
    const raw: P2[] = [], n = ctrl.length, segs = closed ? n : n - 1;
    const at = (i: number) => (closed ? ctrl[((i % n) + n) % n] : ctrl[clamp(i, 0, n - 1)]);
    for (let i = 0; i < segs; i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), k = Math.max(4, Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / 0.5));
      for (let j = 0; j < k; j++) {
        const t = j / k, t2 = t * t, t3 = t2 * t;
        const f = (p: number, q: number, r: number, s: number) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t2 + (3 * q - p - 3 * r + s) * t3);
        raw.push({ x: f(a.x, b.x, c.x, d.x), z: f(a.z, b.z, c.z, d.z) });
      }
    }
    raw.push(closed ? raw[0] : ctrl[n - 1]);
    const cum = [0];
    for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
    this.length = cum[cum.length - 1];
    const cnt = Math.max(4, Math.round(this.length / step)); this.step = this.length / cnt;
    for (let i = 0, j = 0; i < cnt + (closed ? 0 : 1); i++) {
      const s = i * this.step; while (j < cum.length - 2 && cum[j + 1] < s) j++;
      const t = clamp((s - cum[j]) / (cum[j + 1] - cum[j] || 1));
      this.pts.push({ x: lerp(raw[j].x, raw[j + 1].x, t), z: lerp(raw[j].z, raw[j + 1].z, t) });
    }
    const N = this.pts.length;
    for (let i = 0; i < N; i++) { const a = this.pts[this.idx(i - 1)], b = this.pts[this.idx(i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; this.tan.push({ x: (b.x - a.x) / l, z: (b.z - a.z) / l }); }
    const w = Math.round(3 / this.step) || 1;
    for (let i = 0; i < N; i++) { const a = this.tan[this.idx(i - w)], b = this.tan[this.idx(i + w)]; this.curv.push(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z) / (2 * w * this.step)); }
  }
  idx(i: number) { const N = this.pts.length; return this.closed ? ((i % N) + N) % N : clamp(i, 0, N - 1); }
  at(s: number): P2 & { tx: number; tz: number } {
    const f = s / this.step, i = Math.floor(f), t = f - i, a = this.pts[this.idx(i)], b = this.pts[this.idx(i + 1)], d = this.tan[this.idx(i)];
    return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), tx: d.x, tz: d.z };
  }
  /** Nearest sample index, optionally searching only near a hint. */
  nearest(x: number, z: number, hint = -1, window = 60): { i: number; d: number; lat: number } {
    let best = 0, bd = Infinity; const N = this.pts.length;
    const test = (k: number) => { const i = this.idx(k), p = this.pts[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i; } };
    if (hint >= 0) for (let k = -window; k <= window; k++) test(hint + k); else for (let k = 0; k < N; k++) test(k);
    const p = this.pts[best], t = this.tan[best];
    return { i: best, d: Math.sqrt(bd), lat: (x - p.x) * t.z - (z - p.z) * t.x };
  }
}
