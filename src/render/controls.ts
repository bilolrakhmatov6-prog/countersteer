import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { Motorcycle } from '../sim/Motorcycle';
import { Bag, ball, box, disc, rod, tube, type V3 } from './geo';

export interface ControlLayout {
  /** Point along a grip, d metres inboard of the bar end. s = 1 left, -1 right. */
  grip: (s: number, d: number) => V3; off: V3; lineTo: V3; clutch: boolean; shifter: boolean; thumb: boolean; chrome: boolean; dirt: boolean;
  lever: string; reach: number; lines: string; master: string; handbrake: string; race: boolean;
  /** Pegs: x, y, z of the right one, and size factor. */
  peg: V3; q: number; caliperR: V3;
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** Swing of the hand levers in radians, and the grip's twist. */
const SWING = 0.25, TWIST = 0.62, PEDAL = 0.2;

/**
 * The parts of the machine the rider touches. Every moving piece is posed from where the physics says the real control is
 * (`m.lever`, `m.pedal`, `m.clutchLever`, throttle, gear changes), and hands and feet are then solved onto these parts.
 */
export class LiveControls {
  private lv: Record<string, THREE.Group> = {}; private grp: Record<string, THREE.Group> = {}; private axis = new THREE.Vector3(1, 0, 0); twist = 0; press = 0; private shiftT = 0; private lastN = -1; shift = 0; shiftLift = 0; private L: ControlLayout; hand = 0; thumbs = 0; killed = false; start = 0;
  constructor(L: ControlLayout, mats: Record<string, THREE.Material>, F: Bag, C: Bag, private steer: THREE.Group, body: THREE.Group, D: number) {
    this.L = L; const { grip: g, off, q } = L, live = (name: string, parent: THREE.Object3D, pivot: V3, o: V3, f: (b: Bag) => void) => { const b = new Bag(), n = new THREE.Group(); f(b); b.build(mats, n, pivot); n.position.set(...sub(pivot, o)); parent.add(n); this.grp[name] = n; return n; };
    const metal = L.chrome ? 'chrome' : L.lever === 'fold' ? 'accent' : L.lever === 'short' ? 'black' : 'alu', tip = L.lever === 'short' ? 0.048 : 0.004;
    // ---- hand levers. Pivot sits on the perch, blade runs parallel to the grip
    const blade = (s: number, drop: number, zf: number): V3[] => { const p = g(s, 0.158); return [[p[0], p[1] - 0.004 - drop, p[2] + 0.032], [p[0] + s * 0.022, p[1] - 0.008 - drop, p[2] + zf * 0.86], ...[0.105, 0.06, tip].map((d) => add(g(s, d), [0, -0.011 - drop, zf]))]; };
    const lever = (name: string, s: number, drop = 0, zf = 0.058) => { const pts = blade(s, drop, zf), end = add(g(s, tip), [0, -0.011 - drop, zf + 0.001]); this.lv[name] = live(name, this.steer, pts[0], off, (b) => { const r = tube(pts, (t) => 0.0062 - t * 0.0012, D >= 1 ? 26 : 10, 8); b.add(metal, r, ball(...end, 0.0078, 1, 1, 1, 10), rod(add(pts[0], [0, -0.012, 0]), add(pts[0], [0, 0.012, 0]), 0.008, 0.008, 10)); if (L.lever === 'fold') b.add('dark', rod(add(g(s, 0.1), [0, -0.02 - drop, zf]), add(g(s, 0.1), [0, -0.002 - drop, zf]), 0.0062, 0.0062, 8)); if (L.lever !== 'stock') b.add('red', disc(pts[0][0] + s * 0.012, pts[0][1] - 0.001, pts[0][2] + 0.016, 0.0058, 0.012, 10)); }); };
    lever('front', -1); if (L.clutch) lever('clutch', 1); if (L.handbrake === 'hand') lever('hand', 1, L.clutch ? 0.03 : 0, L.clutch ? 0.05 : 0.058);
    // ---- perches, master cylinders, lines and cables
    const line = L.lines === 'steel' ? 'steel' : L.lines === 'kevlar' ? 'accent' : 'rubber', lr = L.lines === 'stock' ? 0.0046 : 0.0036;
    for (const s of [-1, 1]) { const p = g(s, 0.16), hyd = s < 0; if (!hyd && !L.clutch && L.handbrake !== 'hand') { F.add('black', box(...g(s, 0.15), 0.05, 0.036, 0.04, 0.01)); continue; }
      F.add('black', rod(g(s, 0.142), g(s, 0.17), 0.0185, 0.0185, 14), box(p[0], p[1] - 0.004, p[2] + 0.022, 0.034, 0.024, 0.034, 0.006));
      if (hyd) { const radial = L.master !== 'stock'; F.add(radial ? 'gold' : 'black', radial ? rod([p[0] + 0.004, p[1] - 0.002, p[2] + 0.03], [p[0] + 0.012, p[1] - 0.002, p[2] + 0.088], 0.0115, 0.0115, 12) : rod([p[0] - 0.004, p[1], p[2] + 0.04], [p[0] + 0.052, p[1], p[2] + 0.045], 0.0105, 0.0105, 12)); if (L.dirt) F.add('dark', box(p[0] + 0.026, p[1] + 0.018, p[2] + 0.036, 0.046, 0.02, 0.028, 0.005)); else { F.add('black', rod([p[0] + 0.03, p[1] + 0.014, p[2] + 0.044], [p[0] + 0.03, p[1] + 0.05, p[2] + 0.044], 0.018, 0.02, 16)); F.add('dark', rod([p[0] + 0.03, p[1] + 0.05, p[2] + 0.044], [p[0] + 0.03, p[1] + 0.057, p[2] + 0.044], 0.021, 0.021, 16)); }
        const o: V3 = radial ? [p[0] + 0.012, p[1] - 0.002, p[2] + 0.09] : [p[0] + 0.054, p[1], p[2] + 0.046]; F.add('steel', ball(...o, 0.0085, 1, 1, 1, 10)); F.add(line, tube([o, [o[0] * 0.72, o[1] + 0.03, o[2] + 0.045], [-0.07, (o[1] + L.lineTo[1]) / 2 + 0.05, (o[2] + L.lineTo[2]) / 2 + 0.06], [-0.045, L.lineTo[1], L.lineTo[2] + 0.02]], lr, 26, 7)); }
      else { F.add('dark', rod([p[0] - 0.012, p[1] - 0.002, p[2] + 0.036], [p[0] - 0.042, p[1] + 0.004, p[2] + 0.046], 0.0062, 0.0062, 10)); F.add('rubber', rod([p[0] - 0.04, p[1] + 0.004, p[2] + 0.046], [p[0] - 0.066, p[1] + 0.008, p[2] + 0.052], 0.0075, 0.005, 10)); F.add('rubber', tube([[p[0] - 0.064, p[1] + 0.008, p[2] + 0.052], [p[0] * 0.6, p[1] + 0.03, p[2] + 0.085], [0.075, (p[1] + L.lineTo[1]) / 2 + 0.03, (p[2] + L.lineTo[2]) / 2 + 0.05], [0.05, L.lineTo[1] - 0.05, L.lineTo[2]]], 0.0042, 26, 7)); if (L.handbrake === 'hand') F.add(line, tube([[p[0] - 0.02, p[1] - 0.034, p[2] + 0.034], [p[0] * 0.55, p[1] - 0.02, p[2] + 0.07], [0.06, L.lineTo[1] - 0.02, L.lineTo[2] + 0.01]], lr, 20, 7)); }
      // switch housings
      const w = g(s, 0.185); F.add('black', box(w[0], w[1] + 0.004, w[2] - 0.006, 0.026, 0.044, 0.044, 0.009)); if (s > 0) { F.add('dark', box(w[0], w[1] + 0.016, w[2] - 0.0295, 0.015, 0.008, 0.007, 0.002), box(w[0], w[1] - 0.012, w[2] - 0.029, 0.008, 0.009, 0.007, 0.002)); F.add(L.dirt ? 'dark' : 'amber', box(w[0], w[1] + 0.002, w[2] - 0.0295, 0.013, 0.006, 0.006, 0.002)); } }
    const k = g(-1, 0.185); live('kill', this.steer, [k[0], k[1] + 0.014, k[2] - 0.026], off, (b) => { b.add('red', box(k[0], k[1] + 0.014, k[2] - 0.03, 0.017, 0.013, 0.01, 0.003)); }); live('start', this.steer, [k[0], k[1] - 0.009, k[2] - 0.03], off, (b) => { b.add('dark', rod([k[0], k[1] - 0.009, k[2] - 0.024], [k[0], k[1] - 0.009, k[2] - 0.034], 0.0062, 0.006, 12)); });
    // ---- grips: the throttle side turns on the bar, quads use a thumb paddle instead
    const gripGeo = (b: Bag, s: number) => { const a = g(s, -0.015), z = g(s, 0.122); b.add('rubber', rod(a, z, 0.0175, 0.0165, 16), rod(g(s, -0.02), g(s, -0.014), 0.021, 0.021, 16), rod(g(s, 0.12), g(s, 0.126), 0.024, 0.024, 16)); if (D >= 1) { const A = new THREE.Vector3(...a), Z = new THREE.Vector3(...z), d = Z.clone().sub(A).normalize(), u = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(), v = d.clone().cross(u); for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, o = u.clone().multiplyScalar(Math.cos(t) * 0.0172).addScaledVector(v, Math.sin(t) * 0.0172); b.add(i === 0 ? 'accent' : 'rubber', rod(A.clone().addScaledVector(d, 0.004).add(o).toArray() as V3, Z.clone().addScaledVector(d, -0.004).add(o).toArray() as V3, 0.0016, 0.0016, 5)); } } };
    gripGeo(F, 1); if (L.thumb) { gripGeo(F, -1); const p = g(-1, 0.142); F.add('black', box(p[0], p[1] - 0.01, p[2] - 0.012, 0.036, 0.046, 0.05, 0.01)); live('thumb', this.steer, [p[0], p[1] - 0.026, p[2] - 0.02], off, (b) => { b.add(metal, tube([[p[0], p[1] - 0.026, p[2] - 0.02], [p[0] - 0.016, p[1] - 0.034, p[2] - 0.045], [p[0] - 0.034, p[1] - 0.036, p[2] - 0.05]], 0.0055, 10, 8), box(p[0] - 0.036, p[1] - 0.034, p[2] - 0.051, 0.03, 0.022, 0.008, 0.003)); }); }
    else { const c = g(-1, 0.05); live('twist', this.steer, c, off, (b) => { gripGeo(b, -1); b.add('black', rod(g(-1, 0.126), g(-1, 0.141), 0.021, 0.021, 16)); }); this.axis.set(...sub(g(-1, 0.12), g(-1, 0))).normalize(); const t = g(-1, 0.134); for (const o of [0, 0.012]) F.add('rubber', tube([[t[0], t[1] - 0.02, t[2] + 0.012 - o], [t[0] * 0.75, t[1] - 0.045, t[2] + 0.05 - o], [-0.06, L.lineTo[1] + 0.02, L.lineTo[2] - 0.05]], 0.0035, 18, 6)); }
    if (L.handbrake === 'thumb') { const p = g(1, 0.14); F.add('gold', box(p[0], p[1] - 0.022, p[2] - 0.008, 0.03, 0.02, 0.04, 0.005)); live('hand', this.steer, [p[0], p[1] - 0.026, p[2] - 0.018], off, (b) => { b.add(metal, tube([[p[0], p[1] - 0.026, p[2] - 0.018], [p[0] + 0.012, p[1] - 0.03, p[2] - 0.042], [p[0] + 0.036, p[1] - 0.03, p[2] - 0.048]], 0.0055, 10, 8), box(p[0] + 0.034, p[1] - 0.028, p[2] - 0.05, 0.028, 0.02, 0.007, 0.003)); }); }
    // ---- foot controls
    const [px, py, pz] = L.peg, ax = px - 0.05, tz = 0.128 * q; live('pedal', body, [-ax, py - 0.004, pz + 0.018], [0, 0, 0], (b) => { b.add('alu', tube([[-ax, py - 0.004, pz + 0.018], [-ax - 0.004, py - 0.012, pz + 0.07 * q], [-ax - 0.012, py + 0.002, pz + tz]], 0.0068, 14, 8), rod([-ax + 0.012, py - 0.004, pz + 0.018], [-ax - 0.014, py - 0.004, pz + 0.018], 0.011, 0.011, 12)); b.add('steel', box(-px + 0.002, py + 0.007, pz + tz, 0.052, 0.011, 0.034, 0.004)); if (L.dirt) for (let i = 0; i < 4; i++) b.add('steel', box(-px - 0.015 + i * 0.012, py + 0.014, pz + tz, 0.004, 0.007, 0.028, 0.001)); });
    C.add('dark', rod([-ax + 0.014, py + 0.02, pz - 0.03], [-ax + 0.014, py + 0.085, pz - 0.035], 0.012, 0.012, 12)); C.add(line, tube([[-ax + 0.014, py + 0.085, pz - 0.035], [-ax + 0.02, py + 0.11, pz - 0.09], [L.caliperR[0], (py + L.caliperR[1]) / 2 + 0.05, (pz + L.caliperR[2]) / 2], L.caliperR], lr, 20, 6));
    if (L.shifter) live('shifter', body, [ax, py - 0.004, pz + 0.03], [0, 0, 0], (b) => { b.add('alu', tube([[ax, py - 0.004, pz + 0.03], [ax + 0.002, py + 0.002, pz + 0.08 * q], [ax + 0.008, py + 0.012, pz + tz]], 0.006, 12, 8), rod([ax - 0.02, py - 0.004, pz + 0.03], [ax + 0.008, py - 0.004, pz + 0.03], 0.0095, 0.0095, 12)); b.add('rubber', rod([ax + 0.004, py + 0.012, pz + tz], [px + 0.02, py + 0.012, pz + tz], 0.0085, 0.0085, 12)); });
  }
  update(m: Motorcycle, dt: number) {
    const c = m.c, L = this.L, lev = m.lever ?? 0, ped = m.pedal ?? 0, foot = L.handbrake === 'stock' || !m.assists ? 1 : 0; this.press = foot ? ped : 0; this.hand = foot ? 0 : ped; this.twist = damp(this.twist, clamp(c.throttle ?? 0), 24, dt);
    const n = m.shiftN ?? 0; if (n !== this.lastN) { if (this.lastN >= 0) this.shiftT = 1; this.lastN = n; } this.shiftT = Math.max(0, this.shiftT - dt / 0.3); const t = 1 - this.shiftT, pulse = this.shiftT > 0 ? Math.sin(clamp(t * 1.15) * Math.PI) : 0; this.shift = pulse * (m.shiftDir ?? 1); this.shiftLift = this.shiftT > 0 ? 1 : 0;
    const rest = -L.reach * 0.055; for (const [k, s, a] of [['front', -1, lev], ['clutch', 1, m.clutchLever ?? 0]] as const) if (this.lv[k]) this.lv[k].rotation.y = s * (rest + a * (SWING - rest));
    if (this.grp.hand) this.grp.hand.rotation[L.handbrake === 'hand' ? 'y' : 'x'] = L.handbrake === 'hand' ? this.hand * SWING * 0.85 : -this.hand * 0.45;
    if (this.grp.twist) this.grp.twist.quaternion.setFromAxisAngle(this.axis, -this.twist * TWIST); if (this.grp.thumb) this.grp.thumb.rotation.x = -this.twist * 0.6;
    this.grp.pedal.rotation.x = this.press * PEDAL; if (this.grp.shifter) this.grp.shifter.rotation.x = -this.shift * 0.17; this.killed = m.running === false; this.start = m.cranking > 0 ? 1 : 0; this.grp.kill.rotation.x = this.killed ? 0.45 : -0.2; this.grp.start.position.z = this.sz ??= this.grp.start.position.z; if (this.start) this.grp.start.position.z += 0.004;
  }
  private sz?: number;
  private out(p: THREE.Vector3) { return p.applyQuaternion(this.steer.quaternion).add(this.steer.position); }
  /** Point on a lever blade, d metres inboard of the bar end, in the bike's body frame. */
  blade(s: number, d: number, name = s < 0 ? 'front' : 'clutch'): THREE.Vector3 | null { const l = this.lv[name]; if (!l) return null; const drop = name === 'hand' && this.lv.clutch ? 0.03 : 0, zf = drop ? 0.05 : 0.058, p = new THREE.Vector3(...sub(add(this.L.grip(s, d), [0, -0.011 - drop, zf]), this.L.off)).sub(l.position).applyQuaternion(l.quaternion).add(l.position); return this.out(p); }
  gripAt(s: number, d: number) { return this.out(new THREE.Vector3(...sub(this.L.grip(s, d), this.L.off))); }
  /** What a thumb is working right now: throttle paddle, thumb brake, starter or kill switch. */
  thumbAt(s: number): THREE.Vector3 | null {
    const at = (n: string, o: V3) => { const g = this.grp[n]; return this.out(new THREE.Vector3(...o).applyQuaternion(g.quaternion).add(g.position)); };
    if (s < 0) { if (this.start) return at('start', [0, 0, -0.012]); if (this.L.thumb) return at('thumb', [-0.036, -0.008, -0.044]); if (this.killed && this.thumbs > 0) return at('kill', [0, 0, -0.016]); return null; }
    return this.L.handbrake === 'thumb' && this.hand > 0.02 ? at('hand', [0.034, -0.002, -0.042]) : null;
  }
  get tipLimit() { return this.L.lever === 'short' ? 0.055 : 0.0; } get hbKind() { return this.L.handbrake; } get thumbThrottle() { return this.L.thumb; } get pegAngle() { return this.press * PEDAL; }
}
export { TWIST };
