import { clamp, fbm, lerp, noise2, Path, ridged, rng, smooth, type P2 } from '../core/math';
import { Surf } from '../sim/surfaces';
import { addPuddle } from './mx';
import { Features as F, LAYER, makeCourse, makeDeck, placeFeatures, stampTrack, Terrain, World, Zones, type Progress } from './World';

const P = (...a: number[]): P2[] => { const o: P2[] = []; for (let i = 0; i < a.length; i += 2) o.push({ x: a[i], z: a[i + 1] }); return o; };
const SNOW = 128;

/** Map two: a 3 km square wilderness of forest, mountains, a river, lakes, streams and snow line. */
export class ForestWilds extends World {
  id = 'forest' as const; name = 'Northfall Wilderness'; seaLevel = 0; trails: { name: string; path: Path; width: number }[] = []; cabins: { x: number; z: number; yaw: number }[] = [];
  async build(prog: Progress) {
    const n = 2049, t = (this.terrain = new Terrain(n, 1.5)); this.mudMap = new Uint8Array(n * n); this.puddle = new Float32Array(n * n).fill(-1e9);
    const river = new Path(P(520, -1536, 470, -1250, 560, -1000, 430, -760, 500, -520, 380, -300, 220, -160, 60, -60, -60, 80, 20, 300, 190, 480, 160, 720, 300, 940, 260, 1200, 380, 1536), false, 4);
    // coarse distance field to the river
    const G = 257, gs = 12, rd = new Float32Array(G * G); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) rd[j * G + i] = river.nearest(i * gs - 1536, j * gs - 1536).d;
    const riverD = (x: number, z: number) => { const fx = clamp((x + 1536) / gs, 0, G - 1.01), fz = clamp((z + 1536) / gs, 0, G - 1.01), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * G + i; return lerp(lerp(rd[k], rd[k + 1], u), lerp(rd[k + G], rd[k + G + 1], u), v); };
    // coarse large-scale relief, upsampled
    const M = 385, ms = 8, big = new Float32Array(M * M);
    for (let j = 0; j < M; j++) { for (let i = 0; i < M; i++) { const x = i * ms - 1536, z = j * ms - 1536, mt = smooth(120, -1100, z + noise2(x / 500, z / 500, 3) * 260); big[j * M + i] = 22 + fbm(x / 520, z / 520, 4, 1) * 46 + mt * (ridged(x / 620, z / 620, 5, 2) * 250 + 10) + smooth(700, 1500, Math.abs(x)) * 45 * ridged(x / 400, z / 400, 3, 4); } if (j % 64 === 0) await prog(0.04 + 0.1 * j / M, 'Raising mountains'); }
    const bigAt = (x: number, z: number) => { const fx = clamp((x + 1536) / ms, 1, M - 2.01), fz = clamp((z + 1536) / ms, 1, M - 2.01), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; const c = (a: number, b: number, d: number, e: number, w: number) => b + 0.5 * w * (d - a + w * (2 * a - 5 * b + 4 * d - e + w * (3 * (b - d) + e - a))); const r = (q: number) => c(big[q * M + i - 1], big[q * M + i], big[q * M + i + 1], big[q * M + i + 2], u); return c(r(j - 1), r(j), r(j + 1), r(j + 2), v); };
    const lakes = [{ x: -90, z: 90, r: 190, d: 7 }, { x: -790, z: 545, r: 62, d: 4 }, { x: 900, z: 700, r: 120, d: 5 }];
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) {
      const x = i * 1.5 + t.o, z = j * 1.5 + t.o, k = j * n + i; let h = bigAt(x, z) + noise2(x / 34, z / 34, 5) * 1.8 + noise2(x / 13, z / 13, 6) * 0.45;
      const d = riverD(x, z) + noise2(x / 45, z / 45, 7) * 7, wv = 1 - smooth(26, 210, d); if (wv > 0) { const bed = d < 15 ? -2.4 * Math.sqrt(Math.max(0, 1 - (d / 15) ** 2)) : (d - 15) * 0.085; h = lerp(h, Math.min(h, bed + 0.15), wv); }
      for (const L of lakes) { const q = Math.hypot(x - L.x, z - L.z) + noise2(x / 60, z / 60, 8) * 26, w = 1 - smooth(L.r * 0.95, L.r + 130, q); if (w > 0) { const bed = q < L.r ? -L.d * smooth(L.r, L.r * 0.45, q) - 0.3 * smooth(L.r, L.r - 12, q) : (q - L.r) * 0.06; h = lerp(h, Math.min(h, bed), w); } }
      t.h[k] = h;
    } if (j % 128 === 0) await prog(0.14 + 0.34 * j / n, 'Carving rivers and lakes'); }
    // ground cover
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) {
      const k = j * n + i, x = i * 1.5 + t.o, z = j * 1.5 + t.o, h = t.h[k], sl = i && j && i < n - 1 && j < n - 1 ? Math.hypot(t.h[k + 1] - t.h[k - 1], t.h[k + n] - t.h[k - n]) / 3 : 0, v = noise2(x / 24, z / 24, 12);
      t.a[k * 4] = 255; const lit = smooth(-0.15, 0.35, noise2(x / 90, z / 90, 13) + v * 0.25) * (1 - this.meadow(x, z)); if (lit > 0) t.setLayer(k, LAYER.litter, lit * 0.95);
      if (h < 1.1) t.setLayer(k, v > 0.15 ? LAYER.mud : LAYER.sand, smooth(1.1, 0.35, h + v * 0.4));
      const rk = smooth(0.62, 1.0, sl + v * 0.12); if (rk > 0) t.setLayer(k, LAYER.rock, rk); const sn = smooth(SNOW - 14, SNOW + 14, h + v * 16) * (1 - rk * 0.75); if (sn > 0) t.setLayer(k, LAYER.snow, sn);
    } if (j % 256 === 0) await prog(0.48 + 0.12 * j / n, 'Growing ground cover'); }
    await prog(0.6, 'Cutting trails');
    // ---- streams descending into the river
    for (const s of [P(1150, -420, 980, -380, 820, -430, 660, -400, 520, -430), P(-700, -260, -540, -200, -420, -90, -300, 10, -240, 70), P(820, 260, 660, 330, 500, 400, 340, 420, 215, 470)]) { const path = new Path(s, false, 1); let y = 1e9; const lv = path.pts.map((p) => (y = Math.min(y, t.height(p.x, p.z) - 0.1))); const ys = Float32Array.from(lv, (v) => v - 0.28); stampTrack(t, path, { width: 3.4, layer: LAYER.rock, feather: 9, smooth: 3, grade: 2, level: (q) => lv[path.idx(Math.round(q / path.step))] - 0.75 }); for (let i = 0; i < path.pts.length; i++) { const p = path.pts[i]; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const k = t.index(p.x + a * 1.2, p.z + b * 1.2); if (Math.hypot(a, b) < 2.4) this.puddle[k] = Math.max(this.puddle[k], ys[i]); } } this.water.push({ kind: 'ribbon', x: 0, z: 0, y: 0, r: 0, path, ys, half: 2.6 }); }
    // ---- trails
    const r = rng(17), snowy = (path: Path) => { for (let i = 0; i < path.pts.length; i += 2) { const p = path.pts[i]; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const k = t.index(p.x + a, p.z + b); if (t.h[k] > SNOW + 4) t.setLayer(k, LAYER.snow, 0.85); } } };
    const T = (name: string, pts: P2[], closed: boolean, width: number, layer: number, o: { smooth?: number; feather?: number; berm?: number; mud?: number; feats?: Parameters<typeof placeFeatures>[1]; gap?: number } = {}) => { const path = new Path(pts, closed, 0.75); stampTrack(t, path, { width, layer, feather: o.feather ?? 9, smooth: o.smooth ?? 16, berm: o.berm, mud: o.mud, features: o.feats ? placeFeatures(path, o.feats, { from: 60, gap: o.gap ?? 45, maxCurv: 0.025 }) : undefined }, this.mudMap); snowy(path); this.trails.push({ name, path, width }); return path; };
    const loop = T('Forest road', P(420, 620, 560, 560, 720, 600, 760, 760, 640, 900, 470, 860, 330, 820, 120, 850, -80, 900, -300, 860, -430, 700, -400, 520, -480, 340, -640, 240, -780, 80, -720, -120, -560, -330, -360, -420, -160, -330, 40, -300, 240, -380, 460, -400, 680, -300, 820, -120, 840, 80, 720, 240, 560, 320, 420, 420), true, 7, LAYER.dirt, { smooth: 34, feather: 15 });
    const peak = T('Summit rocky path', P(-360, -420, -420, -560, -340, -680, -420, -800, -300, -880, -360, -1000, -240, -1060, -140, -960, -40, -1060, -80, -1180), false, 4, LAYER.rock, { smooth: 18, feather: 11 });
    const mud = T('Beaver Bog trail', P(-400, 520, -500, 600, -600, 560, -700, 640, -660, 740, -760, 820, -900, 780, -960, 660, -920, 540, -980, 420, -880, 320, -760, 330, -660, 250), false, 4.6, LAYER.mud, { smooth: 14, mud: 0.55 });
    const single = T('Fern Gully singletrack', P(760, 760, 860, 840, 830, 940, 930, 1000, 1040, 940, 1120, 1000, 1080, 1120, 960, 1160, 860, 1100, 760, 1160, 640, 1100, 620, 990, 540, 930, 470, 860), false, 2.6, LAYER.dirt, { smooth: 9, feather: 7, berm: 0.6, feats: [F.roller(0.8, 9), F.table(1.1, 6, 4, 7)] });
    const snow = T('White Ridge snow trail', P(680, -300, 800, -400, 900, -520, 850, -640, 940, -760, 1040, -700, 1140, -800, 1080, -930, 960, -960, 860, -1060, 720, -1040, 700, -900, 620, -780, 700, -640, 640, -520, 680, -300), false, 4.5, LAYER.dirt, { smooth: 18, feather: 12 });
    const hid = T('Old logging cut', P(40, -300, -20, -420, 60, -540, -40, -640, 60, -760, 200, -720, 240, -580, 300, -460, 240, -380), false, 3.4, LAYER.litter, { smooth: 12 });
    const lake = T('Lakeshore path', P(-300, 860, -260, 700, -340, 560, -300, 400, -330, 250, -260, 130, -300, -60, -200, -160, -160, -330), false, 3.4, LAYER.dirt, { smooth: 14 });
    await prog(0.72, 'Building bridges');
    // ---- timber bridges wherever a trail meets the river
    for (const tr of this.trails) { const p = tr.path; let inW = false, a = 0; for (let i = 0; i <= p.pts.length; i++) { const q = p.pts[p.idx(i)], wet = i < p.pts.length && t.height(q.x, q.z) < 0.35 && (riverD(q.x, q.z) < 32 || tr.path === lake || tr.path === loop); if (wet && !inW) { inW = true; a = i; } else if (!wet && inW) { inW = false; const m = Math.round(15 / p.step), i0 = Math.max(0, a - m), i1 = Math.min(p.pts.length - 1, i + m), sub: P2[] = []; for (let k = i0; k <= i1; k += 4) sub.push(p.pts[k]); if (sub.length < 5) continue; const bp = new Path(sub, false, 1), y0 = t.height(sub[0].x, sub[0].z), y1 = t.height(sub[sub.length - 1].x, sub[sub.length - 1].z), N = bp.pts.length, ys = new Float32Array(N); for (let k = 0; k < N; k++) { const u = k / (N - 1); ys[k] = lerp(y0, y1, u) + (2.4 - Math.min(2, (y0 + y1) / 2)) * smooth(0, 0.22, u) * smooth(1, 0.78, u) + 0.04; } const d = makeDeck(bp, ys, Math.max(1.7, tr.width / 2 + 0.2), Surf.Wood, 'timber', 'Timber bridge', 1.05); this.decks.push(d); this.addRails(d); } } }
    // ---- puddles and trail obstacles
    for (let s = 40; s < mud.length - 30; s += 22 + r() * 26) { const p = mud.at(s); if (t.height(p.x, p.z) > 1.2) addPuddle(this, p.x + (r() - 0.5) * 1.5, p.z + (r() - 0.5) * 1.5, 2 + r() * 3.4, 0.18 + r() * 0.5); }
    for (let s = 50; s < loop.length; s += 110 + r() * 160) { const p = loop.at(s); if (t.height(p.x, p.z) > 2) addPuddle(this, p.x + (r() - 0.5) * 4, p.z + (r() - 0.5) * 4, 1.6 + r() * 1.6, 0.08 + r() * 0.1); }
    const log = (p: { x: number; z: number; tx: number; tz: number }, half: number, rad: number) => this.solids.add({ x: p.x, z: p.z, y: t.height(p.x, p.z) + rad * 0.4, hx: half, hy: rad, hz: rad, yaw: Math.atan2(p.tx, p.tz) + (r() - 0.5) * 0.5, shape: 'log', climb: true });
    const rock = (x: number, z: number, rad: number, h: number) => this.solids.add({ x, z, y: t.height(x, z) - 0.06, hx: rad, hy: h, hz: rad * (0.7 + r() * 0.5), yaw: r() * 6, shape: 'dome', climb: true });
    for (const tr of [single, hid]) for (let s = 40; s < tr.length - 20; s += 34 + r() * 46) log(tr.at(s), 2.4, 0.11 + r() * 0.11);
    for (let s = 30; s < peak.length - 10; s += 3 + r() * 6) { const p = peak.at(s), o = (r() - 0.5) * 3.8, z = 0.25 + r() * 0.5; rock(p.x + p.tz * o, p.z - p.tx * o, z, 0.07 + z * 0.2); }
    // roots under the trees, fallen sticks everywhere, potholes on the forest road
    const across = (p: { x: number; z: number; tx: number; tz: number }, w: number) => { const o = (r() - 0.5) * w; return { x: p.x + p.tz * o, z: p.z - p.tx * o, a: Math.atan2(p.tx, p.tz) + (r() - 0.5) * 1.2 }; };
    for (const [tr, gap] of [[single, 7], [hid, 9], [lake, 13], [mud, 26]] as const) for (let s = 25; s < tr.length - 20; s += gap * (0.6 + r() * 1.4)) { const p = tr.at(s), q = across(p, 1.4); if (t.height(q.x, q.z) < 0.9) continue; if (r() < 0.66) for (let k = 0, m = 1 + Math.floor(r() * 4); k < m; k++) this.root(q.x + p.tx * k * 0.42, q.z + p.tz * k * 0.42, q.a + (r() - 0.5) * 0.5, 0.6 + r() * 1.1, 0.03 + r() * 0.055); else this.branch(q.x, q.z, q.a, 0.4 + r() * 0.8, 0.015 + r() * 0.022); }
    for (let s = 30; s < loop.length - 10; s += 16 + r() * 34) { const q = across(loop.at(s), 5); if (t.height(q.x, q.z) < 0.9) continue; if (r() < 0.62) this.pothole(q.x, q.z, 0.3 + r() * 0.35, 0.045 + r() * 0.06); else this.branch(q.x, q.z, q.a, 0.4 + r() * 0.7, 0.014 + r() * 0.02); }
    this.zones = new Zones(t); for (const [a, b] of [[0.03, 0.2], [0.3, 0.47], [0.62, 0.88]]) this.zones.gravel(loop, a, b, 3.2); this.zones.gravel(lake, 0.5, 0.7, 1.7); this.zones.paintMud(73);
    // solid boulders off the trails
    for (let i = 0; i < 1500; i++) { const x = (r() - 0.5) * 2900, z = (r() - 0.5) * 2900; if (this.trailDist(x, z) < 5 || t.height(x, z) < -1) continue; const q = 0.5 + r() * r() * 2.4; this.solids.add({ x, z, y: t.height(x, z) - q * 0.2, hx: q, hy: q * (0.55 + r() * 0.4), hz: q * (0.7 + r() * 0.5), yaw: r() * 6, shape: 'dome' }); }
    await prog(0.8, 'Planting forest'); this.plant(r);
    const C = (c: Parameters<typeof makeCourse>[1]) => this.courses.push(makeCourse(this, c));
    C({ id: 'fo-loop', name: 'Forest Road Rally', kind: 'circuit', type: 'enduro', path: loop, width: 7, laps: 1, desc: 'Five kilometres of flowing gravel, river crossings and timber bridges.', every: 220 });
    C({ id: 'fo-single', name: 'Fern Gully', kind: 'sprint', type: 'enduro', path: single, width: 2.6, laps: 1, desc: 'Narrow singletrack with logs hidden in the ferns.' });
    C({ id: 'fo-bog', name: 'Beaver Bog', kind: 'sprint', type: 'mud', path: mud, width: 4.6, laps: 1, desc: 'Deep mud, deeper puddles.' });
    C({ id: 'fo-peak', name: 'Summit Assault', kind: 'hill', type: 'rock', path: peak, width: 4, laps: 1, desc: 'Climb the rocky path past the snow line.' });
    C({ id: 'fo-snow', name: 'White Ridge', kind: 'sprint', type: 'enduro', path: snow, width: 4.5, laps: 1, desc: 'High, cold and slippery. Studded tires recommended.' });
    const near = (p: Path, u: number) => p.at(p.length * u), poi = (id: string, name: string, x: number, z: number, note: string, rad = 14) => this.pois.push({ id: 'fo-' + id, name, x, z, r: rad, note });
    const q = (p: Path, u: number) => { const a = near(p, u); return [a.x, a.z] as const; };
    poi('summit', 'Northfall Summit', ...q(peak, 0.99), 'The end of the rocky path'); poi('lake', 'Mirror Lake shore', ...q(lake, 0.45), 'Ride quietly at sunrise'); poi('bog', 'Heart of the Bog', ...q(mud, 0.5), 'You made it this far'); poi('fern', 'Fern Gully', ...q(single, 0.42), 'Deep in the green'); poi('ridge', 'White Ridge', ...q(snow, 0.5), 'Above the snow line'); poi('logging', 'Abandoned logging camp', ...q(hid, 0.5), 'Nobody has cut here for decades'); poi('mill', 'River bend cabin', 330, 690, 'A cabin by the river'); poi('meadow', 'Long Meadow', -560, 1080, 'Open field', 40); poi('eastlake', 'Heron Pond', 790, 610, 'Small lake to the east', 26); poi('west', 'West overlook', -1180, 60, 'Off the trail network', 34); poi('north', 'Glacier bowl', 240, -1180, 'High and lonely', 34); poi('south', 'South clearing', 40, 1260, 'Hidden field', 40);
    for (const [x, z, yaw] of [[338, 700, 0.4], [80, -650, 1.2], [-240, 640, -1.3], [560, 520, 2.4]]) { const y = t.height(x, z); this.cabins.push({ x, z, yaw }); this.solids.add({ x, z, y: y + 1.6, hx: 3.2, hy: 2.2, hz: 2.5, yaw, shape: 'box' }); }
    const s0 = loop.at(4); this.spawn = { x: s0.x, z: s0.z, yaw: Math.atan2(s0.tx, s0.tz) };
    this.spawns = this.trails.map((tr) => { const p = tr.path.at(5); return { name: tr.name, x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) }; });
  }
  private meadow(x: number, z: number) { return Math.max(1 - smooth(0.7, 1.2, Math.hypot((x + 560) / 260, (z - 1080) / 170)), 1 - smooth(0.7, 1.2, Math.hypot((x - 40) / 170, (z - 1260) / 120)), 1 - smooth(0.7, 1.2, Math.hypot((x - 560) / 190, (z - 160) / 120))); }
  private tg: Float32Array | null = null;
  /** Distance to nearest trail, capped at ~40 m, from a coarse grid. */
  trailDist(x: number, z: number) {
    const S = 4, N = 768; if (!this.tg) { const g = (this.tg = new Float32Array(N * N).fill(40)); for (const t of this.trails) for (let i = 0; i < t.path.pts.length; i += 3) { const p = t.path.pts[i], ci = Math.floor((p.x + 1536) / S), cj = Math.floor((p.z + 1536) / S); for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) { const u = ci + a, v = cj + b; if (u < 0 || v < 0 || u >= N || v >= N) continue; const d = Math.hypot(u * S + S / 2 - 1536 - p.x, v * S + S / 2 - 1536 - p.z) - t.width / 2; if (d < g[v * N + u]) g[v * N + u] = d; } } }
    const i = clamp(Math.floor((x + 1536) / S), 0, N - 1), j = clamp(Math.floor((z + 1536) / S), 0, N - 1); return this.tg[j * N + i];
  }
  private plant(r: () => number) {
    const max = 62000, X = new Float32Array(max), Y = new Float32Array(max), Z = new Float32Array(max), S = new Float32Array(max), K = new Uint8Array(max), t = this.terrain; let c = 0;
    for (let i = 0; i < 260000 && c < max; i++) {
      let x = (r() - 0.5) * 3000, z = (r() - 0.5) * 3000; if (i % 3 === 0) { const tr = this.trails[Math.floor(r() * this.trails.length)], p = tr.path.at(r() * tr.path.length), o = (tr.width / 2 + 2.2 + r() * 30) * (r() < 0.5 ? -1 : 1); x = p.x + p.tz * o; z = p.z - p.tx * o; }
      if (Math.abs(x) > 1500 || Math.abs(z) > 1500) continue; const h = t.height(x, z); if (h < 0.9 || h > 205) continue; if (this.trailDist(x, z) < 2.1) continue; const m = this.meadow(x, z); if (r() < m * 0.99) continue; const k = t.index(x, z); if (t.layerAt(k, LAYER.rock) > 0.5) continue; if (this.puddle![k] > -1e8) continue;
      const den = 0.55 + noise2(x / 120, z / 120, 33) * 0.6 - smooth(120, 200, h) * 0.6; if (r() > den) continue;
      const pine = smooth(18, 70, h) * 0.75 + 0.3 + noise2(x / 160, z / 160, 34) * 0.4, s = (0.62 + r() * 0.75) * (h > 140 ? 0.7 : 1); X[c] = x; Y[c] = h - 0.2; Z[c] = z; S[c] = s; K[c] = r() < pine ? (r() < 0.3 ? 1 : 0) : r() < 0.55 ? 2 : 3; c++;
      this.solids.add({ x, z, y: h + 4, hx: 0.2 * s, hy: 4, hz: 0.2 * s, yaw: 0, shape: 'cyl' });
    }
    this.trees = { x: X, y: Y, z: Z, s: S, kind: K, n: c };
  }
  regionName(x: number, z: number) { let best = this.name, bd = 14; for (const t of this.trails) { const d = t.path.nearest(x, z).d; if (d < bd) { bd = d; best = t.name; } } return best; }
}
