import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { clamp, lerp, noise2, Path, smooth, type P2 } from '../core/math';
import type { GroundHit, GroundModel } from '../sim/Motorcycle';
import { Surf, type GroundState } from '../sim/surfaces';

const ease = (u: number) => u * u * (3 - 2 * u);
export type MapId = 'mx' | 'forest' | 'nyc';
/** Splat layers: A = grass, dirt, mud, sand · B = rock, snow, litter, asphalt */
export const LAYER = { grass: 0, dirt: 1, mud: 2, sand: 3, rock: 4, snow: 5, litter: 6, asphalt: 7 } as const;
const LAYER_SURF = [Surf.Grass, Surf.Dirt, Surf.Mud, Surf.Sand, Surf.Rock, Surf.Snow, Surf.Grass, Surf.Asphalt];

export class Terrain {
  h: Float32Array; a: Uint8Array; b: Uint8Array; size: number; o: number;
  constructor(public n: number, public cell: number) { this.h = new Float32Array(n * n); this.a = new Uint8Array(n * n * 4); this.b = new Uint8Array(n * n * 4); this.size = (n - 1) * cell; this.o = -this.size / 2; }
  height(x: number, z: number): number {
    const fx = clamp((x - this.o) / this.cell, 0, this.n - 1.001), fz = clamp((z - this.o) / this.cell, 0, this.n - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * this.n + i, h = this.h;
    const a = h[k], b = h[k + 1], c = h[k + this.n], d = h[k + this.n + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  index(x: number, z: number) { const i = clamp(Math.round((x - this.o) / this.cell), 0, this.n - 1), j = clamp(Math.round((z - this.o) / this.cell), 0, this.n - 1); return j * this.n + i; }
  setLayer(k: number, layer: number, w: number) {
    k *= 4; const keep = 1 - w; for (let i = 0; i < 4; i++) { this.a[k + i] = this.a[k + i] * keep; this.b[k + i] = this.b[k + i] * keep; }
    if (layer < 4) this.a[k + layer] = Math.min(255, this.a[k + layer] + 255 * w); else this.b[k + layer - 4] = Math.min(255, this.b[k + layer - 4] + 255 * w);
  }
  layerAt(k: number, l: number) { return (l < 4 ? this.a[k * 4 + l] : this.b[k * 4 + l - 4]) / 255; }
  dominant(k: number) { let best = 0, w = -1; for (let l = 0; l < 8; l++) { const v = l < 4 ? this.a[k * 4 + l] : this.b[k * 4 + l - 4]; if (v > w) { w = v; best = l; } } return best; }
}

/** Finer ground types painted over the splat layers: r gravel on dirt, then g thick, b sandy, a waterlogged on mud. Physics and the terrain shader read the same map. */
export class Zones {
  d: Uint8Array; constructor(public t: Terrain, public n = 1024) { this.d = new Uint8Array(n * n * 4); }
  index(x: number, z: number) { const n = this.n, s = n / this.t.size; return (clamp(Math.floor((z - this.t.o) * s), 0, n - 1) * n + clamp(Math.floor((x - this.t.o) * s), 0, n - 1)) * 4; }
  /** Mud character follows the lie of the land: broad noise picks thick or sandy patches, local hollows hold water. */
  paintMud(seed: number) {
    const { n, t, d } = this, c = t.size / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = t.o + (i + 0.5) * c, z = t.o + (j + 0.5) * c, k = t.index(x, z); if (t.layerAt(k, LAYER.mud) < 0.2) continue;
      const a = noise2(x / 34, z / 34, seed), b = noise2(x / 27, z / 27, seed + 5), h = t.height(x, z), dip = (t.height(x + 5, z) + t.height(x - 5, z) + t.height(x, z + 5) + t.height(x, z - 5)) / 4 - h, q = (j * n + i) * 4;
      d[q + 1] = 255 * smooth(0.02, 0.2, a); d[q + 2] = 255 * smooth(0.02, 0.2, -a) * smooth(-0.3, 0, b); d[q + 3] = 255 * smooth(0.02, 0.22, dip * 1.4 + b * 0.35); }
  }
  /** Gravelled stretches along a trail, between fractions a and b of its length. */
  gravel(p: Path, a: number, b: number, half: number) { const c = this.t.size / this.n, r = Math.ceil(half / c) + 1; for (let s = a * p.length; s < b * p.length; s += c * 0.7) { const q = p.at(s); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const x = q.x + i * c, z = q.z + j * c, w = 1 - smooth(half * 0.75, half * 1.15, Math.hypot(i * c, j * c) + noise2(x * 0.4, z * 0.4, 8) * 0.6), k = this.index(x, z); this.d[k] = Math.max(this.d[k], 255 * w); } } }
}

/** Where rain collects. One tiling height tile is read by the tyres and, as a texture, by every ground shader, so the puddle you see is the one you hit. */
export const POOL_N = 256, POOL_SIZE = 72, POOL_DEEP = 0.075;
export const poolTile = (() => {
  const d = new Float32Array(POOL_N * POOL_N), lat = (f: number, s: number) => { const g = new Float32Array(f * f); let r = s; for (let i = 0; i < g.length; i++) { r = (r * 16807) % 2147483647; g[i] = r / 2147483647; } return (u: number, v: number) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = ease(x - i), b = ease(y - j), q = (p: number, o: number) => g[((o % f + f) % f) * f + ((p % f + f) % f)]; return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b); }; };
  const o = [lat(9, 11), lat(19, 23), lat(41, 57), lat(90, 91)], w = [0.5, 0.27, 0.15, 0.08]; let i = 0; for (let y = 0; y < POOL_N; y++) for (let x = 0; x < POOL_N; x++) d[i++] = o.reduce((s, f, k) => s + f(x / POOL_N, y / POOL_N) * w[k], 0);
  // rank the values so that `pool` maps directly onto the share of ground that is under water
  const sorted = Float32Array.from(d).sort(); for (let k = 0; k < d.length; k++) { let a = 0, b = d.length - 1; while (a < b) { const m = (a + b) >> 1; if (sorted[m] < d[k]) a = m + 1; else b = m; } d[k] = a / d.length; } return d;
})();
/** Metres of standing water for fill level `pool`; at 1 about a fifth of level ground is covered. */
export function poolDepth(x: number, z: number, pool: number) {
  const n = POOL_N, u = (x / POOL_SIZE - Math.floor(x / POOL_SIZE)) * n - 0.5, v = (z / POOL_SIZE - Math.floor(z / POOL_SIZE)) * n - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = (p: number, o: number) => poolTile[((o + n) % n) * n + ((p + n) % n)];
  return (pool * 0.2 - lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b)) * POOL_DEEP / 0.2;
}

export interface Solid { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; shape: 'box' | 'cyl' | 'log' | 'dome' | 'hole'; climb?: boolean; /** Small stuff on the trail, drawn differently from cut logs. */ kind?: 'root' | 'branch'; id?: number; }
export class SolidHash {
  items: Solid[] = []; private cells = new Map<number, number[]>();
  constructor(public cell = 32) {}
  private key(i: number, j: number) { return (i + 5000) * 10007 + (j + 5000); }
  add(s: Solid) {
    s.id = this.items.length; this.items.push(s); const r = Math.hypot(s.hx, s.hz), c = this.cell;
    for (let i = Math.floor((s.x - r) / c); i <= Math.floor((s.x + r) / c); i++) for (let j = Math.floor((s.z - r) / c); j <= Math.floor((s.z + r) / c); j++) { const k = this.key(i, j); let a = this.cells.get(k); if (!a) this.cells.set(k, (a = [])); a.push(s.id); }
  }
  at(x: number, z: number) { return this.cells.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell))); }
  near(x: number, z: number, r: number, f: (s: Solid) => void) {
    const c = this.cell, seen = new Set<number>();
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) { const a = this.cells.get(this.key(i, j)); if (a) for (const id of a) if (!seen.has(id)) { seen.add(id); const s = this.items[id]; if (Math.hypot(s.x - x, s.z - z) < r + Math.hypot(s.hx, s.hz)) f(s); } }
  }
}

/** Elevated roadway (bridge or ramp) along a path. */
export interface Deck { path: Path; y: Float32Array; half: number; surf: Surf; kind: string; name: string; rail: number; minX: number; maxX: number; minZ: number; maxZ: number; }
export function makeDeck(path: Path, y: Float32Array, half: number, surf: Surf, kind: string, name: string, rail = 1): Deck {
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of path.pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  return { path, y, half, surf, kind, name, rail, minX: a - half, maxX: b + half, minZ: c - half, maxZ: d + half };
}
export interface Course {
  id: string; name: string; kind: 'circuit' | 'sprint' | 'hill'; type: 'mx' | 'sx' | 'enduro' | 'sand' | 'mud' | 'rock' | 'road' | 'hill' | 'city'; path: Path; width: number; laps: number; desc: string;
  gates: { x: number; z: number; yaw: number; w: number }[]; speed: Float32Array; par: [number, number, number]; user?: boolean;
}
export interface Poi { id: string; name: string; x: number; z: number; r: number; note: string; y?: number; }
export interface TreeSet { x: Float32Array; y: Float32Array; z: Float32Array; s: Float32Array; kind: Uint8Array; n: number; }
export interface WaterBody { kind: 'plane' | 'ribbon' | 'disc'; y: number; x: number; z: number; r: number; path?: Path; ys?: Float32Array; half?: number; }
export type Progress = (p: number, label: string) => Promise<void>;

export abstract class World implements GroundModel {
  abstract id: MapId; abstract name: string;
  terrain!: Terrain; state: GroundState = { wet: 0, snow: 0, temp: 20 }; wind = new Vector3();
  solids = new SolidHash(); decks: Deck[] = []; courses: Course[] = []; pois: Poi[] = []; water: WaterBody[] = []; seaLevel = -1e9;
  puddle: Float32Array | null = null; zones: Zones | null = null; mudMap: Uint8Array | null = null; trees: TreeSet = { x: new Float32Array(0), y: new Float32Array(0), z: new Float32Array(0), s: new Float32Array(0), kind: new Uint8Array(0), n: 0 };
  spawn = { x: 0, z: 0, yaw: 0 }; spawns: { name: string; x: number; z: number; yaw: number }[] = [];
  abstract build(p: Progress): Promise<void>;
  regionName(_x: number, _z: number): string { return this.name; }
  /** Extra height layer such as pavements; return -Infinity for none. */
  protected over(_x: number, _z: number, _o: GroundHit): void {}

  query(x: number, y: number, z: number, o: GroundHit): GroundHit {
    const t = this.terrain, h = t.height(x, z), e = t.cell * 0.5;
    const dx = (t.height(x + e, z) - t.height(x - e, z)) / (2 * e), dz = (t.height(x, z + e) - t.height(x, z - e)) / (2 * e), il = 1 / Math.sqrt(dx * dx + dz * dz + 1);
    o.h = h; o.nx = -dx * il; o.ny = il; o.nz = -dz * il; const k = t.index(x, z), l = t.dominant(k);
    o.surf = LAYER_SURF[l]; o.sink = 0; o.curv = 0; let bog = 0;
    if (l === LAYER.mud) { o.sink = this.mudMap ? this.mudMap[k] / 255 * 0.32 : 0.08; const Z = this.zones; if (Z) { const q = Z.index(x, z), th = Z.d[q + 1], sa = Z.d[q + 2], wa = Z.d[q + 3]; if (Math.max(th, sa, wa) > 110) { if (wa >= th && wa >= sa) { o.surf = Surf.Bog; bog = 0.02 + wa / 255 * 0.07; } else if (th >= sa) { o.surf = Surf.ThickMud; o.sink *= 1.3; } else { o.surf = Surf.SandyMud; o.sink *= 0.75; } } } }
    else if (l === LAYER.dirt && this.zones && this.zones.d[this.zones.index(x, z)] > 120) o.surf = Surf.Gravel; else if (l === LAYER.sand) o.sink = 0.07; else if (l === LAYER.snow) o.sink = 0.08;
    if (o.surf !== Surf.Asphalt && this.state.snow > 0.2) o.sink = Math.max(o.sink, this.state.snow * 0.07);
    o.water = this.seaLevel; if (this.puddle && this.puddle[k] > o.water) o.water = this.puddle[k];
    if (bog) o.water = Math.max(o.water, h + bog);
    this.over(x, z, o); const pool = this.state.pool || 0; if (pool > 0.02 && o.ny > 0.985) { const d = poolDepth(x, z, pool); if (d > 0) o.water = Math.max(o.water, o.h + d); }
    const ids = this.solids.at(x, z);
    if (ids) for (const id of ids) { const s = this.solids.items[id]; if (s.climb) this.climb(s, x, y, z, o); }
    for (const d of this.decks) if (x > d.minX && x < d.maxX && z > d.minZ && z < d.maxZ) this.onDeck(d, x, y, z, o);
    return o;
  }
  private climb(s: Solid, x: number, y: number, z: number, o: GroundHit) {
    if (s.shape === 'hole') { const ax = (x - s.x) / s.hx, az = (z - s.z) / s.hx, r2 = ax * ax + az * az; if (r2 >= 1) return; const rim = o.h; o.h -= s.hy * (1 - r2 * r2); const m = s.hy * 4 * r2 / s.hx, gx = -o.nx / o.ny + ax * m, gz = -o.nz / o.ny + az * m, l = 1 / Math.hypot(gx, 1, gz); o.nx = -gx * l; o.ny = l; o.nz = -gz * l; o.curv = r2 > 0.6 ? 9 : 0; const w = Math.max(this.state.pool || 0, this.state.wet - 0.4); if (w > 0.05) o.water = Math.max(o.water, rim - s.hy * (1 - Math.min(1, w * 1.3))); return; }
    const dx = x - s.x, dz = z - s.z, c = Math.cos(s.yaw), n = Math.sin(s.yaw), lx = dx * c - dz * n, lz = dx * n + dz * c; let top = -1e9, sx = 0, sz = 0;
    if (s.shape === 'log') { if (Math.abs(lx) < s.hx && Math.abs(lz) < s.hy) { const q = Math.sqrt(s.hy * s.hy - lz * lz); top = s.y + q; sz = lz / Math.max(q, 0.12); } }
    else if (s.shape === 'dome') { const r2 = (lx / s.hx) ** 2 + (lz / s.hz) ** 2; if (r2 < 1) { const q = Math.sqrt(1 - r2); top = s.y + s.hy * q; const m = s.hy / Math.max(q, 0.25); sx = lx / (s.hx * s.hx) * m; sz = lz / (s.hz * s.hz) * m; } }
    else if (Math.abs(lx) < s.hx && Math.abs(lz) < s.hz) top = s.y + s.hy;
    if (top > o.h && top < y + 0.35) { o.h = top; o.curv = s.shape === 'log' ? 1 / s.hy : s.shape === 'dome' ? 1 / Math.max(0.1, Math.min(s.hx, s.hz)) : Math.max(s.hx - Math.abs(lx), s.hz - Math.abs(lz)) < 0.12 ? 9 : 0; const wx = sx * c + sz * n, wz = -sx * n + sz * c, l = 1 / Math.hypot(wx, 1, wz); o.nx = wx * l; o.ny = l; o.nz = wz * l; o.surf = s.shape === 'dome' ? Surf.Rock : s.shape === 'log' ? Surf.Wood : Surf.Concrete; o.sink = 0; }
  }
  private deckHint = new Map<Deck, number>();
  private onDeck(d: Deck, x: number, y: number, z: number, o: GroundHit) {
    let hint = this.deckHint.get(d) ?? -1; let q = d.path.nearest(x, z, hint, 12); if (q.d > d.half * 1.5 + 6) q = d.path.nearest(x, z); if (q.d > d.half * 1.5 + 6) return; this.deckHint.set(d, q.i);
    if (Math.abs(q.lat) > d.half) return; const p = d.path.pts[q.i], t = d.path.tan[q.i], al = (x - p.x) * t.x + (z - p.z) * t.z, i = q.i, j = d.path.idx(al > 0 ? i + 1 : i - 1); if (i === j && Math.abs(al) > d.path.step) return;
    const f = clamp(Math.abs(al) / d.path.step), h = lerp(d.y[i], d.y[j], f), g = i === j ? 0 : (d.y[j] - d.y[i]) / d.path.step * Math.sign(al || 1);
    if (h > o.h && h < y + 0.6) { o.h = h; const l = 1 / Math.hypot(g, 1); o.nx = -g * t.x * l; o.ny = l; o.nz = -g * t.z * l; o.surf = d.surf; o.sink = 0; o.curv = 0; o.water = -1e9; const pool = this.state.pool || 0; if (pool > 0.02) { const w = poolDepth(x, z, pool); if (w > 0) o.water = h + w; } }
  }
  /** Deck side rails become solid boxes so you cannot ride through them. */
  addRails(d: Deck) {
    const st = Math.max(1, Math.round(4 / d.path.step)); for (let i = 0; i + st < d.path.pts.length; i += st) { const a = d.path.pts[i], b = d.path.pts[i + st], ya = d.y[i], yb = d.y[i + st], yaw = Math.atan2(b.x - a.x, b.z - a.z), t = d.path.tan[i], l = Math.hypot(b.x - a.x, b.z - a.z);
      if ((ya + yb) / 2 - this.terrain.height(a.x, a.z) < 0.6) continue;
      for (const s of [-1, 1]) this.solids.add({ x: (a.x + b.x) / 2 + s * t.z * d.half, z: (a.z + b.z) / 2 - s * t.x * d.half, y: (ya + yb) / 2 + d.rail / 2, hx: 0.12, hy: d.rail / 2, hz: l / 2, yaw, shape: 'box' }); }
  }
  /** Living root half buried across a trail. */
  root(x: number, z: number, yaw: number, half: number, r: number) { this.solids.add({ x, z, y: this.groundY(x, z) - r * 0.25, hx: half, hy: r, hz: r, yaw, shape: 'log', climb: true, kind: 'root' }); }
  /** Fallen stick lying on the ground: a small jolt, not an obstacle. */
  branch(x: number, z: number, yaw: number, half: number, r: number) { this.solids.add({ x, z, y: this.groundY(x, z) + r * 0.3, hx: half, hy: r, hz: r, yaw, shape: 'log', climb: true, kind: 'branch' }); }
  pothole(x: number, z: number, r: number, d: number) { this.solids.add({ x, z, y: this.groundY(x, z), hx: r, hy: d, hz: r, yaw: 0, shape: 'hole', climb: true }); }
  groundY(x: number, z: number) { return this.terrain.height(x, z); }
}

// ------------------------------------------------------------------ track building
export type Feature = { s: number; len: number; f: (u: number) => number; name: string };
export const Features = {
  table: (h: number, up: number, flat: number, down: number) => ({ len: up + flat + down, name: 'Tabletop', f: (u: number) => (u < up ? h * Math.pow(u / up, 1.55) : u < up + flat ? h : h * (1 - ease((u - up - flat) / down))) }),
  double: (h: number, up: number, gap: number, down: number) => ({ len: up + gap + down, name: 'Double', f: (u: number) => (u < up ? h * Math.pow(u / up, 1.5) : u < up + gap ? h * (0.25 + 0.75 * Math.pow(Math.abs(2 * (u - up) / gap - 1), 2.4)) : h * (1 - ease((u - up - gap) / down))) }),
  whoops: (h: number, per: number, n: number) => ({ len: per * n, name: 'Whoops', f: (u: number) => h * (0.5 - 0.5 * Math.cos(u / per * Math.PI * 2)) }),
  roller: (h: number, len: number) => ({ len, name: 'Roller', f: (u: number) => h * (0.5 - 0.5 * Math.cos(u / len * Math.PI * 2)) }),
  stepup: (h: number, up: number, flat: number, down: number) => ({ len: up + flat + down, name: 'Step-up', f: (u: number) => (u < up ? h * Math.pow(u / up, 1.3) : u < up + flat ? h * 0.92 : h * 0.92 * (1 - ease((u - up - flat) / down))) }),
};
type Shape = Omit<Feature, 's'>;
/** Fill straights with the given features in order. */
export function placeFeatures(path: Path, shapes: Shape[], opts: { from?: number; lead?: number; gap?: number; maxCurv?: number } = {}): Feature[] {
  const out: Feature[] = [], lead = opts.lead ?? 9, gap = opts.gap ?? 13, N = path.pts.length, bad = opts.maxCurv ?? 0.02; let k = 0, i = Math.round((opts.from ?? 45) / path.step);
  while (i < N && shapes.length) {
    if (Math.abs(path.curv[i]) > bad) { i++; continue; }
    let j = i; while (j < N && Math.abs(path.curv[j]) <= bad) j++;
    let s = i * path.step + lead; const end = j * path.step - lead;
    for (let tries = 0; tries < shapes.length;) { const f = shapes[k % shapes.length]; if (s + f.len < end) { out.push({ ...f, s }); s += f.len + gap; k++; tries = 0; } else { k++; tries++; } }
    i = j;
  }
  return out;
}
export interface StampOpts { width: number; layer: number; feather?: number; smooth?: number; berm?: number; features?: Feature[]; cut?: number; mud?: number; level?: (s: number) => number; crown?: number; grade?: number; edge?: number; }
/** Average of the lowest and highest profiles that respect a maximum grade. */
function limitGrade(y: Float32Array, g: number, closed: boolean) {
  const n = y.length, lo = Float32Array.from(y), hi = Float32Array.from(y);
  for (let pass = 0; pass < (closed ? 2 : 1); pass++) { for (let i = 0; i < n; i++) { const j = i ? i - 1 : closed ? n - 1 : 0; lo[i] = Math.min(lo[i], lo[j] + g); hi[i] = Math.max(hi[i], hi[j] - g); } for (let i = n - 1; i >= 0; i--) { const j = i < n - 1 ? i + 1 : closed ? 0 : n - 1; lo[i] = Math.min(lo[i], lo[j] + g); hi[i] = Math.max(hi[i], hi[j] - g); } }
  for (let i = 0; i < n; i++) y[i] = (lo[i] + hi[i]) / 2;
}
let scratchD: Float32Array | null = null, scratchI: Int32Array | null = null;
/** Carve a path into the terrain; returns final centre-line heights. */
export function stampTrack(t: Terrain, path: Path, o: StampOpts, mudMap?: Uint8Array | null): Float32Array {
  const half = o.width / 2, fe = o.feather ?? 5, R = half + fe, N = path.pts.length, base = new Float32Array(N), sm = Math.max(1, Math.round((o.smooth ?? 16) / path.step));
  const raw = path.pts.map((p, i) => (o.level ? o.level(i * path.step) : t.height(p.x, p.z)));
  for (let i = 0; i < N; i++) { let a = 0, w = 0; for (let k = -sm; k <= sm; k++) { const g = 1 - Math.abs(k) / (sm + 1); a += raw[path.idx(i + k)] * g; w += g; } base[i] = a / w - (o.cut ?? 0); }
  limitGrade(base, (o.grade ?? 0.36) * path.step, path.closed);
  if (!scratchD || scratchD.length < t.h.length) { scratchD = new Float32Array(t.h.length).fill(1e9); scratchI = new Int32Array(t.h.length); }
  const D = scratchD, I = scratchI!, touched: number[] = [], cell = t.cell, rc = Math.ceil(R / cell), step = Math.max(1, Math.floor(cell * 0.5 / path.step));
  for (let i = 0; i < N; i += step) { const p = path.pts[i], ci = Math.round((p.x - t.o) / cell), cj = Math.round((p.z - t.o) / cell);
    for (let a = -rc; a <= rc; a++) for (let b = -rc; b <= rc; b++) { const x = ci + a, z = cj + b; if (x < 0 || z < 0 || x >= t.n || z >= t.n) continue; const wx = t.o + x * cell - p.x, wz = t.o + z * cell - p.z, d2 = wx * wx + wz * wz; if (d2 > R * R) continue; const k = z * t.n + x; if (d2 < D[k]) { if (D[k] > 1e8) touched.push(k); D[k] = d2; I[k] = i; } } }
  const feat = (s: number) => { let y = 0; for (const f of o.features ?? []) { const u = s - f.s; if (u > 0 && u < f.len) y += f.f(u); } return y; };
  const newH = new Float32Array(touched.length); let ti = 0;
  for (const k of touched) {
    const i = I[k], p = path.pts[i], tn = path.tan[i], x = t.o + (k % t.n) * cell, z = t.o + Math.floor(k / t.n) * cell, al = (x - p.x) * tn.x + (z - p.z) * tn.z, lat = (x - p.x) * tn.z - (z - p.z) * tn.x, ad = Math.sqrt(D[k]);
    const s = i * path.step + al, c = path.curv[i], j = path.idx(i + Math.sign(al)); let y = lerp(base[i], base[j], clamp(Math.abs(al) / path.step)) + feat(s) * (1 - smooth(half * 0.92, half + 1.6, Math.abs(lat)));
    if (o.berm) { const turn = clamp((Math.abs(c) - 0.02) * 22), out = lat * (c > 0 ? 1 : -1); y += o.berm * turn * smooth(half * 0.15, half * 1.0, out) * (1 - smooth(half * 1.0, half + 2.2, out) * 0.6); }
    if (o.crown) y -= o.crown * (lat / half) ** 2;
    const w = 1 - smooth(half * (o.features ? 1 : 0.9), R, ad); newH[ti++] = lerp(t.h[k], y, w);
    const edge = o.edge ?? 0.8, lw = 1 - smooth(half - edge * 0.4, half + edge, ad + noise2(x * 0.35, z * 0.35, 5) * edge * 0.7); if (lw > 0) { t.setLayer(k, o.layer, lw); if (o.mud && mudMap && o.layer === LAYER.mud) mudMap[k] = Math.max(mudMap[k], 255 * o.mud * lw); }
  }
  touched.forEach((k, q) => { t.h[k] = newH[q]; D[k] = 1e9; });
  return Float32Array.from(path.pts, (p) => t.height(p.x, p.z));
}
const LAT: Record<Course['type'], number> = { mx: 9.5, sx: 9.5, enduro: 6, sand: 7, mud: 4.5, rock: 4.2, road: 10.2, hill: 7, city: 7.5 };
const VMAX: Record<Course['type'], number> = { mx: 24, sx: 15, enduro: 17, sand: 18, mud: 10, rock: 7, road: 62, hill: 19, city: 38 };
export function makeCourse(w: World, c: { id: string; name: string; kind: Course['kind']; type: Course['type']; path: Path; width: number; laps: number; desc: string; every?: number; user?: boolean }): Course {
  const { path } = c, N = path.pts.length, v = new Float32Array(N), hit = { h: 0, nx: 0, ny: 1, nz: 0, surf: 0, sink: 0, water: 0, curv: 0 };
  const ys = path.pts.map((p) => { w.query(p.x, 500, p.z, hit); return hit.h; });
  const k = Math.max(1, Math.round(2.2 / path.step));
  for (let i = 0; i < N; i++) { const a = ys[path.idx(i - k)], b = ys[i], d = ys[path.idx(i + k)], dd = (a - 2 * b + d) / (k * path.step) ** 2; let m = Math.min(VMAX[c.type], Math.sqrt(LAT[c.type] / Math.max(Math.abs(path.curv[i]), 0.002)));
    if (dd < -0.02 && c.type !== 'city') m = Math.min(m, Math.sqrt(9.81 * (c.type === 'rock' ? 1.4 : 3.6) / -dd)); v[i] = Math.max(c.type === 'rock' ? 3 : 4.5, m); }
  const acc = c.type === 'road' || c.type === 'city' ? 5.5 : 4.2, br = c.type === 'road' || c.type === 'city' ? 7 : 4.6, passes = c.kind === 'circuit' ? 2 : 1;
  for (let q = 0; q < passes; q++) { for (let i = 1; i < N * 1; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * acc * path.step)); if (path.closed) v[0] = Math.min(v[0], v[N - 1]); for (let i = N - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[path.idx(i + 1)] ** 2 + 2 * br * path.step)); }
  let T = 0; for (const x of v) T += path.step / x; const every = c.every ?? clamp(path.length / 10, 45, 160), n = Math.max(3, Math.round(path.length / every)), gates = [];
  for (let g = 1; g <= n; g++) { const s = path.closed ? (g % n) * path.length / n : g * path.length / n - (g === n ? 1 : 0), p = path.at(s); gates.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz), w: c.width }); }
  return { ...c, gates, speed: v, par: [1.06, 1.22, 1.5].map((k) => T * k * (c.type === 'mud' ? 1.6 : 1)) as [number, number, number] }; // the estimate knows bends and jumps, not how deep mud holds a wheel back
}

/** Streams static colliders in and out around tracked positions. */
export class ColliderStreamer {
  private live = new Map<number, RAPIER.Collider>(); private t = 0;
  constructor(private rapier: RAPIER.World, private world: World) {}
  update(dt: number, centres: P2[], force = false) {
    this.t -= dt; if (this.t > 0 && !force) return; this.t = 0.2; const want = new Set<number>();
    for (const c of centres) this.world.solids.near(c.x, c.z, 34, (s) => { if (s.shape === 'hole' || s.kind) return; want.add(s.id!); if (!this.live.has(s.id!)) this.live.set(s.id!, this.make(s)); });
    for (const [id, col] of this.live) if (!want.has(id)) { this.rapier.removeCollider(col, false); this.live.delete(id); }
  }
  private make(s: Solid) {
    let d: RAPIER.ColliderDesc; const h = s.yaw / 2;
    if (s.shape === 'cyl') d = RAPIER.ColliderDesc.cylinder(s.hy, s.hx); else if (s.shape === 'log') d = RAPIER.ColliderDesc.cylinder(s.hx, s.hy * 0.9); else if (s.shape === 'dome') d = RAPIER.ColliderDesc.ball(Math.min(s.hx, s.hz, s.hy) * 0.85); else d = RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz);
    if (s.shape === 'log') { const q = { x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }, r = Math.SQRT1_2; d.setRotation({ x: q.y * r, y: q.y * r, z: q.w * r, w: q.w * r }); } else d.setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) });
    return this.rapier.createCollider(d.setTranslation(s.x, s.y, s.z).setFriction(0.5).setCollisionGroups(s.climb ? 0x0004ffff : 0x0001ffff));
  }
  dispose() { for (const c of this.live.values()) this.rapier.removeCollider(c, false); this.live.clear(); }
}
