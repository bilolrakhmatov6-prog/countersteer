import { clamp, fbm, lerp, noise2, Path, ridged, rng, smooth, type P2 } from '../core/math';
import { Surf } from '../sim/surfaces';
import { Features as F, LAYER, makeCourse, placeFeatures, stampTrack, Terrain, World, Zones, type Course, type Progress } from './World';

export interface Stand { x: number; z: number; yaw: number; w: number; rows: number; }
const P = (...a: number[]): P2[] => { const o: P2[] = []; for (let i = 0; i < a.length; i += 2) o.push({ x: a[i], z: a[i + 1] }); return o; };

/** Map one: a professional off-road competition park, 1.5 km square. */
export class MotocrossPark extends World {
  id = 'mx' as const; name = 'Red Mesa Motocross Park'; stands: Stand[] = []; arena = { x: 330, z: 420, w: 150, d: 100 }; banners: { x: number; z: number; yaw: number; w: number; text: string }[] = []; tents: { x: number; z: number; yaw: number; c: string }[] = [];
  async build(prog: Progress) {
    const t = (this.terrain = new Terrain(1537, 1)), n = t.n; this.mudMap = new Uint8Array(n * n); this.puddle = new Float32Array(n * n).fill(-1e9);
    await prog(0.05, 'Shaping terrain');
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) {
      const x = i + t.o, z = j + t.o, k = j * n + i; let h = fbm(x / 260, z / 260, 4, 11) * 15 + fbm(x / 60, z / 60, 2, 21) * 1.6;
      const mt = smooth(-250, -640, z) * smooth(210, -40, x); if (mt > 0) h += mt * (ridged(x / 330, z / 330, 4, 31) * 95 + 26);
      const rim = smooth(610, 768, Math.max(Math.abs(x), Math.abs(z))); if (rim > 0) h += rim * (26 + 34 * ridged(x / 180, z / 180, 3, 41));
      const dn = this.duneMask(x, z); if (dn > 0) h += dn * (Math.abs(noise2(x / 42, z / 30, 51)) * 6.5 + 1);
      const pad = 1 - smooth(1, 1.35, Math.max(Math.abs(x - this.arena.x) / 105, Math.abs(z - this.arena.z) / 78)); h = lerp(h, 2, pad);
      const pk = 1 - smooth(1, 1.5, Math.max(Math.abs(x - 90) / 60, Math.abs(z - 420) / 80)); h = lerp(h, 2, pk);
      const road = 1 - smooth(0.92, 1.3, Math.max(Math.abs(x - 390) / 290, Math.abs(z + 390) / 245)); h = lerp(h, h * 0.38, road);
      t.h[k] = h;
      const g = noise2(x / 38, z / 38, 61) * 0.5 + 0.5; t.a[k * 4] = 255; const dry = smooth(0.45, 0.8, g + noise2(x / 9, z / 9, 62) * 0.15); if (dry > 0) t.setLayer(k, LAYER.dirt, dry * 0.75);
      if (dn > 0.02) t.setLayer(k, LAYER.sand, clamp(dn * 1.8)); if (pk > 0.2) t.setLayer(k, LAYER.dirt, pk * 0.8);
    } if (j % 256 === 0) await prog(0.05 + 0.3 * j / n, 'Shaping terrain'); }
    // rock on steep ground
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i, s = Math.hypot(t.h[k + 1] - t.h[k - 1], t.h[k + n] - t.h[k - n]) / 2, w = smooth(0.55, 0.95, s + noise2(i / 11, j / 11, 71) * 0.12); if (w > 0) t.setLayer(k, LAYER.rock, w); }
    await prog(0.42, 'Building jumps and berms');

    // ---- 1. outdoor national
    const nat = new Path(P(-60, 300, -170, 305, -275, 300, -345, 262, -330, 200, -250, 190, -170, 205, -120, 170, -150, 120, -230, 112, -330, 118, -400, 80, -405, 0, -340, -35, -260, -10, -180, 10, -100, -15, -20, -45, 40, 0, 20, 70, -35, 105, -20, 160, 45, 185, 62, 245, 10, 292), true, 0.5);
    const nf = placeFeatures(nat, [F.table(2.2, 9, 12, 12), F.double(1.9, 8, 11, 10), F.roller(1.1, 12), F.table(3, 11, 18, 15), F.whoops(0.55, 5.2, 7), F.stepup(2.4, 10, 14, 16), F.double(2.4, 9, 15, 12), F.table(1.7, 8, 8, 10)], { from: 40 });
    stampTrack(t, nat, { width: 9.5, layer: LAYER.dirt, feather: 9, smooth: 14, berm: 1.7, features: nf });
    // ---- 2. stadium supercross
    const A = this.arena, sx = new Path(P(-40, -36, 0, -36, 42, -36, 58, -26, 42, -16, 0, -16, -34, -16, -44, -7, -34, 2, 0, 2, 42, 2, 58, 12, 42, 22, 0, 22, -44, 22, -62, 12, -66, -8, -58, -28).map((p) => ({ x: p.x + A.x, z: p.z + A.z })), true, 0.5);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i + t.o - A.x, z = j + t.o - A.z; if (Math.abs(x) < A.w / 2 && Math.abs(z) < A.d / 2 - 2) t.setLayer(j * n + i, LAYER.dirt, 1); }
    const sf = placeFeatures(sx, [F.double(1.7, 6, 7.5, 7), F.table(1.5, 6, 6, 7), F.whoops(0.6, 3.6, 10), F.roller(1, 7), F.roller(1, 7), F.double(2, 6.5, 12, 8), F.roller(0.9, 6), F.roller(0.9, 6)], { from: 22, lead: 4, gap: 5, maxCurv: 0.03 });
    stampTrack(t, sx, { width: 7.5, layer: LAYER.dirt, feather: 2.4, smooth: 6, berm: 1.3, features: sf, level: () => 2 });
    // ---- 3. sand
    const sand = new Path(P(330, 30, 390, 10, 460, 30, 540, 5, 620, 40, 640, 110, 590, 160, 530, 130, 470, 150, 440, 205, 370, 215, 310, 180, 350, 120, 300, 80), true, 0.5);
    stampTrack(t, sand, { width: 9, layer: LAYER.sand, feather: 10, smooth: 9, berm: 1.5, features: placeFeatures(sand, [F.roller(1.2, 14), F.whoops(0.7, 6.5, 5), F.table(1.8, 9, 9, 11)], { from: 30, maxCurv: 0.03 }) });
    // ---- 4. bog
    const bog = new Path(P(-560, -90, -490, -110, -470, -40, -530, -5, -500, 60, -540, 120, -620, 110, -680, 60, -640, 0, -690, -60, -640, -115), true, 0.5);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i + t.o, z = j + t.o, d = Math.max(Math.abs(x + 580) / 130, Math.abs(z) / 140); if (d < 1.3) { const k = j * n + i, w = 1 - smooth(0.9, 1.25, d); t.h[k] = lerp(t.h[k], 1.5 + noise2(x / 25, z / 25, 81) * 0.8, w * 0.93); const m = w * smooth(-0.15, 0.3, noise2(x / 16, z / 16, 82)); if (m > 0.02) { t.setLayer(k, LAYER.mud, m); this.mudMap[k] = 200 * m; } } }
    stampTrack(t, bog, { width: 8, layer: LAYER.mud, feather: 6, smooth: 14, mud: 0.42, cut: 0.25, features: placeFeatures(bog, [F.roller(0.7, 11)], { from: 30, maxCurv: 0.03, gap: 26 }) }, this.mudMap);
    const r = rng(7);
    for (let q = 0; q < 26; q++) { const p = bog.at(r() * bog.length), rad = 2.5 + r() * 4.5; this.addPuddle(p.x + (r() - 0.5) * 5, p.z + (r() - 0.5) * 5, rad, 0.2 + r() * 0.35); }
    // ---- 5. boulder garden
    const rock = new Path(P(-560, 240, -500, 250, -480, 310, -530, 340, -500, 390, -560, 430, -630, 400, -600, 350, -660, 320, -640, 260), true, 0.5);
    stampTrack(t, rock, { width: 6.5, layer: LAYER.rock, feather: 5, smooth: 8 });
    for (let s = 25; s < rock.length - 14; s += 2.6 + r() * 3) { const p = rock.at(s), kind = r(); if (kind < 0.14) { const lr = 0.13 + r() * 0.13; this.log(p.x, p.z, Math.atan2(p.tx, p.tz), 3.6, lr); } else { const o = (r() - 0.5) * 6, sz = 0.35 + r() * 0.75; this.boulder(p.x + p.tz * o, p.z - p.tx * o, sz, 0.1 + sz * 0.22, r()); } }
    // ---- 6. hill climb
    const hill = new Path(P(-170, -240, -175, -330, -165, -430, -185, -530, -178, -620, -180, -690), false, 0.5), h0 = t.height(-170, -240);
    const topY = 118; stampTrack(t, hill, { width: 13, layer: LAYER.dirt, feather: 26, smooth: 8, grade: 0.75, level: (s) => { const u = clamp((s - 40) / (hill.length - 75)); return h0 + topY * (Math.pow(u, 1.45) * 0.95 + 0.05 * u) + Math.max(0, Math.sin(s / 9)) * 0.5 * smooth(0.1, 0.4, u); } });
    // ---- 7. road circuit
    const road = new Path(P(330, -190, 440, -185, 560, -190, 640, -230, 655, -310, 590, -350, 520, -330, 455, -365, 480, -430, 570, -440, 640, -490, 615, -575, 520, -600, 420, -575, 350, -600, 250, -610, 175, -560, 180, -480, 250, -430, 300, -380, 240, -330, 160, -310, 150, -230, 220, -195), true, 0.5);
    stampTrack(t, road, { width: 22, layer: LAYER.dirt, feather: 16, smooth: 40 }); stampTrack(t, road, { width: 13, layer: LAYER.asphalt, feather: 3, smooth: 40, edge: 0.35 });
    // ---- 8. mountain trail
    const trail = new Path(P(-60, -200, -120, -260, -60, -330, -90, -400, -40, -470, -90, -550, -40, -620, -110, -660, -260, -650, -330, -590, -300, -500, -380, -440, -340, -350, -400, -280, -310, -230, -200, -200), true, 0.5);
    stampTrack(t, trail, { width: 4.2, layer: LAYER.dirt, feather: 9, smooth: 12, berm: 0.5 });
    for (let s = 60; s < trail.length; s += 38 + r() * 50) { const p = trail.at(s); if (Math.abs(p.x + 175) < 24) continue; if (r() < 0.4) this.log(p.x, p.z, Math.atan2(p.tx, p.tz), 2.8, 0.13 + r() * 0.08); else this.boulder(p.x + (r() - 0.5) * 3, p.z + (r() - 0.5) * 3, 0.5, 0.16, r()); }
    // roots, sticks and gravel on the ridge trail; braking holes on the paddock road side of it
    for (let s = 22; s < trail.length; s += 9 + r() * 22) { const p = trail.at(s), a = Math.atan2(p.tx, p.tz) + (r() - 0.5) * 1.1, o = (r() - 0.5) * 1.6, x = p.x + p.tz * o, z = p.z - p.tx * o; if (r() < 0.55) for (let k = 0, m = 1 + Math.floor(r() * 3); k < m; k++) this.root(x + p.tx * k * 0.45, z + p.tz * k * 0.45, a + (r() - 0.5) * 0.4, 0.7 + r() * 0.9, 0.035 + r() * 0.045); else if (r() < 0.6) this.branch(x, z, a, 0.4 + r() * 0.6, 0.016 + r() * 0.02); else this.pothole(x, z, 0.3 + r() * 0.25, 0.05 + r() * 0.06); }
    this.zones = new Zones(t); this.zones.gravel(trail, 0.3, 0.42, 2); this.zones.gravel(trail, 0.7, 0.84, 2); this.zones.gravel(hill, 0.25, 0.4, 5); this.zones.paintMud(41);
    await prog(0.72, 'Timing gates');
    const C = (c: Parameters<typeof makeCourse>[1]) => { const k = makeCourse(this, c); this.courses.push(k); return k; };
    const cn = C({ id: 'mx-national', name: 'Red Mesa National', kind: 'circuit', type: 'mx', path: nat, width: 9.5, laps: 3, desc: 'Outdoor motocross with big tabletops, doubles and deep berms.' });
    C({ id: 'mx-sx', name: 'Stadium Supercross', kind: 'circuit', type: 'sx', path: sx, width: 7.5, laps: 5, desc: 'Tight lanes, rhythm sections, whoops and a triple under the lights.' });
    C({ id: 'mx-sand', name: 'Dune Basin', kind: 'circuit', type: 'sand', path: sand, width: 9, laps: 3, desc: 'Deep sand. Keep the front light and the throttle open.' });
    C({ id: 'mx-bog', name: 'The Bog', kind: 'circuit', type: 'mud', path: bog, width: 8, laps: 2, desc: 'Knee-deep mud and standing water.' });
    C({ id: 'mx-rocks', name: 'Boulder Garden', kind: 'circuit', type: 'rock', path: rock, width: 6.5, laps: 1, desc: 'Rocks and logs at walking pace. Balance over speed.' });
    C({ id: 'mx-hill', name: 'The Widowmaker', kind: 'hill', type: 'hill', path: hill, width: 13, laps: 1, desc: 'A straight run up a mountain that keeps getting steeper.' });
    C({ id: 'mx-road', name: 'Mesa Raceway', kind: 'circuit', type: 'road', path: road, width: 13, laps: 3, desc: 'A flowing asphalt grand prix circuit.' });
    C({ id: 'mx-trail', name: 'Ridge Trail', kind: 'circuit', type: 'enduro', path: trail, width: 4.2, laps: 1, desc: 'Singletrack to the summit and back.' });
    // ---- stands, tents, banners
    const st = (x: number, z: number, yaw: number, w: number, rows: number) => { this.stands.push({ x, z, yaw, w, rows }); const d = rows * 0.85; this.solids.add({ x: x - Math.sin(yaw) * d / 2, z: z - Math.cos(yaw) * d / 2, y: this.groundY(x, z) + 1.5, hx: w / 2, hy: 3, hz: d / 2, yaw, shape: 'box' }); };
    st(A.x, A.z - 56, 0, 130, 22); st(A.x, A.z + 44, Math.PI, 130, 22); st(A.x + 82, A.z - 6, -Math.PI / 2, 76, 18); st(A.x - 86, A.z - 6, Math.PI / 2, 76, 18);
    st(-130, 326, Math.PI, 90, 14); st(-235, 325, Math.PI, 60, 10); st(430, -166, Math.PI, 120, 14); st(-130, 60, 0, 40, 8);
    for (let i = 0; i < 26; i++) { const x = 50 + (i % 5) * 17, z = 372 + Math.floor(i / 5) * 17; this.tents.push({ x, z, yaw: 0, c: ['#c8261e', '#f2f2ee', '#1d4f9e', '#e8b21a', '#23262a'][(i * 7) % 5] }); for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) this.solids.add({ x: x + a, z: z + b, y: 3, hx: 0.08, hy: 1.6, hz: 0.08, yaw: 0, shape: 'cyl' }); }
    this.plantTrees(); await prog(0.8, 'Planting trees');
    const s0 = cn.path.at(cn.path.length - 14); this.spawn = { x: s0.x, z: s0.z, yaw: Math.atan2(s0.tx, s0.tz) };
    this.spawns = this.courses.map((c) => { const p = c.path.at(c.kind === 'circuit' ? c.path.length - 14 : 4); return { name: c.name, x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) }; }); this.spawns.push({ name: 'Paddock', x: 88, z: 350, yaw: 0 });
    this.pois = [{ id: 'mx-summit', name: 'Mesa summit', x: -180, z: -688, r: 16, note: 'Top of the hill climb' }, { id: 'mx-paddock', name: 'Paddock', x: 88, z: 410, r: 40, note: 'Team tents' }];
  }
  private duneMask(x: number, z: number) { return 1 - smooth(0.75, 1.15, Math.max(Math.abs(x - 475) / 205, Math.abs(z - 105) / 145)); }
  addPuddle(x: number, z: number, r: number, d: number) { addPuddle(this, x, z, r, d); }
  log(x: number, z: number, yaw: number, half: number, r: number) { this.solids.add({ x, z, y: this.groundY(x, z) + r * 0.45, hx: half, hy: r, hz: r, yaw, shape: 'log', climb: true }); }
  boulder(x: number, z: number, r: number, h: number, q: number) { this.solids.add({ x, z, y: this.groundY(x, z) - 0.05, hx: r, hy: h, hz: r * (0.7 + q * 0.5), yaw: q * 6, shape: 'dome', climb: true }); }
  private plantTrees() {
    const r = rng(99), X: number[] = [], Y: number[] = [], Z: number[] = [], S: number[] = [], K: number[] = [], t = this.terrain;
    for (let i = 0; i < 26000 && X.length < 5200; i++) { const x = (r() - 0.5) * 1480, z = (r() - 0.5) * 1480, k = t.index(x, z); if (t.layerAt(k, 0) < 0.55 || noise2(x / 70, z / 70, 91) < -0.02 + (z < -200 ? -0.2 : 0.08)) continue; if (nearCourse(this.courses, x, z, 9)) continue; if (Math.abs(x - 90) < 75 && Math.abs(z - 420) < 95) continue; if (Math.abs(x - this.arena.x) < 115 && Math.abs(z - this.arena.z) < 90) continue;
      const y = t.height(x, z), s = 0.7 + r() * 0.6; X.push(x); Y.push(y - 0.15); Z.push(z); S.push(s); K.push(z < -260 ? (r() < 0.8 ? 0 : 1) : r() < 0.35 ? 0 : 2); this.solids.add({ x, z, y: y + 3, hx: 0.17 * s, hy: 3, hz: 0.17 * s, yaw: 0, shape: 'cyl' }); }
    this.trees = { x: Float32Array.from(X), y: Float32Array.from(Y), z: Float32Array.from(Z), s: Float32Array.from(S), kind: Uint8Array.from(K), n: X.length };
  }
  regionName(x: number, z: number) { let best = this.name, bd = 45; for (const c of this.courses) { const d = c.path.nearest(x, z).d; if (d < bd) { bd = d; best = c.name; } } return best; }
}
export function nearCourse(cs: Course[], x: number, z: number, m: number) { for (const c of cs) { const st = 8; for (let i = 0; i < c.path.pts.length; i += st) { const p = c.path.pts[i]; if (Math.abs(p.x - x) < m + c.width / 2 + 2 && Math.abs(p.z - z) < m + c.width / 2 + 2) return true; } } return false; }
export function addPuddle(w: World, x: number, z: number, r: number, d: number) {
  const t = w.terrain, rc = Math.ceil((r + 1.5) / t.cell), ci = Math.round((x - t.o) / t.cell), cj = Math.round((z - t.o) / t.cell); let low = 1e9;
  for (let a = -rc; a <= rc; a++) for (let b = -rc; b <= rc; b++) { const k = (cj + b) * t.n + ci + a; if (k >= 0 && k < t.h.length && Math.hypot(a, b) * t.cell < r + 1.2) low = Math.min(low, t.h[k]); }
  for (let a = -rc; a <= rc; a++) for (let b = -rc; b <= rc; b++) { const k = (cj + b) * t.n + ci + a; if (k < 0 || k >= t.h.length) continue; const q = Math.hypot(a, b) * t.cell / r, s = 1 - smooth(0.55, 1.05, q); if (s <= 0) continue; t.h[k] = lerp(t.h[k], low - d, s); if (t.dominant(k) !== LAYER.rock) t.setLayer(k, LAYER.mud, s * 0.85); if (w.mudMap) w.mudMap[k] = Math.max(w.mudMap[k], 90 * s); if (w.puddle) w.puddle[k] = low - 0.04; }
  w.water.push({ kind: 'disc', x, z, y: low - 0.04, r: r * 1.12 });
}
export { Surf };
