import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { clamp, damp, lerp, smooth } from '../core/math';
import { Ctx, GRAV, Motorcycle, SUB, wheel, type Wheel } from './Motorcycle';
import type { Spec } from './spec';
import type { Surf } from './surfaces';

const hit = { h: 0, nx: 0, ny: 1, nz: 0, surf: 0 as Surf, sink: 0, water: 0, curv: 0 }, t1 = new Vector3();

/**
 * Four-wheeler. Engine, clutch, hydraulics and tyres come from Motorcycle, everything that makes a quad a quad is here:
 * it steers with the front wheels instead of leaning, nothing balances it, load moves between four contact patches,
 * chain-drive models have a solid rear axle that resists turning, and it rolls over if the outside wheels grip too well.
 * `front` and `rear` hold the average of each pair for gauges, sound and shared logic.
 */
export class Quad extends Motorcycle {
  private declare k: Ctx[]; private declare axle: { w: number; R: number };
  /** Lateral acceleration (m/s2) at which the inside wheels lift with the rider hanging off. */
  declare tip: number; private declare ayMax: number;
  protected shell(mk: (d: RAPIER.ColliderDesc) => void) {
    const s = this.spec, q = s.quad!, side = (front: boolean, x: number) => { const w = wheel(front, front ? s.rF : s.rR); w.x = x; return w; };
    this.wheels = [side(true, q.trackF / 2), side(true, -q.trackF / 2), side(false, q.trackR / 2), side(false, -q.trackR / 2)]; this.k = this.wheels.map(() => new Ctx()); this.axle = { w: 0, R: s.rR };
    const f = q.trackR / 2, y = s.rR + 0.1 - s.cgH;
    mk(RAPIER.ColliderDesc.cuboid(0.16, 0.12, s.wb * 0.42).setTranslation(0, y + 0.08, 0));
    mk(RAPIER.ColliderDesc.cuboid(f * 0.8, 0.05, 0.16).setTranslation(0, s.bike.seat - 0.12 - s.cgH, -s.wb * 0.38)); mk(RAPIER.ColliderDesc.cuboid(f * 0.8, 0.05, 0.16).setTranslation(0, s.bike.seat - 0.12 - s.cgH, s.wb * 0.38));
    mk(RAPIER.ColliderDesc.capsule(0.3, 0.05).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }).setTranslation(0, s.bike.seat + 0.2 - s.cgH, s.wb * 0.22));
  }
  reset(x: number, y: number, z: number, heading: number, speed = 0) {
    for (const w of this.wheels) { w.s = w.front ? this.spec.sagF : this.spec.sagR; w.sv = 0; w.w = speed / w.R; w.steer = 0; } this.riderLat = 0; this.steerAngle = 0; super.reset(x, y, z, heading, speed); this.leanLimit = 0.5;
  }
  /** Largest steering angle worth using at speed v: past this the front tyres just push. */
  private lock(v: number) {
    const s = this.spec, q = s.quad!, tk = (q.trackF + q.trackR) / 4, mu = this.front.contact ? this.front.mu : 0.8; this.tip = GRAV * (tk + s.riderKg / s.mass * 0.3) / s.cgH;
    this.ayMax = Math.min(mu * GRAV, this.assists.level ? this.tip * [1, 0.8, 0.7][this.assists.level] : 99); return Math.min(s.steerMax, Math.atan(s.wb * this.ayMax / Math.max(v * v, 4)) * [1.7, 1.15, 1.05][this.assists.level] + [0.045, 0.02, 0.012][this.assists.level]);
  }
  steerFor(k: number, v: number) { return Math.atan(this.spec.wb * k * (1.1 + v * v * 0.0016)) / this.lock(v); }

  protected ride(dt: number, on: boolean, gF: boolean, gR: boolean, grounded: boolean, v: number, av: number) {
    const s = this.spec, c = this.c, A = this.assists, q = s.quad!, st = on ? clamp(c.steer, -1, 1) : 0, rollRate = this.ang.dot(this.fwd);
    // ---- handlebars turn the front wheels, the inner one further than the outer (Ackermann)
    const slide = av > 5 && A.level ? Math.atan2(this.vel.dot(this.left), Math.max(3, v)) : 0;
    const lk = this.lock(av), over = A.level ? clamp(1 - (Math.abs(this.gLat) * GRAV / this.ayMax - 0.95) * 3, -0.2, 1) : 1; // a rider who feels the inside wheels go light straightens up
    const want = clamp(st * lk * over - clamp(slide, -0.5, 0.5) * [0, 0.45, 0.75][A.level] * smooth(5, 9, av), -s.steerMax, s.steerMax); this.steerAngle += clamp(damp(this.steerAngle, want, 13, dt) - this.steerAngle, -4.5 * dt, 4.5 * dt);
    const tn = Math.tan(this.steerAngle); for (const w of this.wheels) if (w.front) w.steer = Math.atan(tn / (1 + tn * w.x / s.wb));
    this.roll(dt);
    // ---- rider: slides across the seat into the turn, and throws weight at a wheel that is lifting
    const n = grounded ? (gR ? this.rear.hit : this.front.hit) : null, r = t1.copy(this.left).negate(), bank = n ? Math.atan2(n.nx * r.x + n.nz * r.z, n.ny) : 0, tilt = this.lean - bank;
    const inside = clamp(this.gLat * -1.1 + st * 0.35 * smooth(2, 8, av), -1, 1), save = A.level ? clamp(-tilt * 5 - rollRate * 0.9, -1, 1) * smooth(0.06, 0.16, Math.abs(tilt)) : 0, uphill = clamp(-this.lean * 1.6, -0.8, 0.8) * smooth(0.12, 0.3, Math.abs(bank));
    this.riderLat = damp(this.riderLat, on ? clamp(inside + save + uphill, -1, 1) : 0, 6, dt); if (!on) return;
    if (grounded) {
      this.T.addScaledVector(this.fwd, s.riderKg * GRAV * 0.3 * this.riderLat - rollRate * s.izz * (A.level ? 2.2 : 0.9)); this.T.y -= this.ang.y * s.iyy * [0.2, 0.7, 1.2][A.level];
      this.T.addScaledVector(this.left, s.riderKg * GRAV * 0.3 * this.riderShift + (gF && gR ? 0 : this.pitchRate() * s.ixx * (A.level ? 2.2 : 0.8)));
    } else {
      const k = [0.45, 0.8, 1.15][A.level], pr = this.pitchRate(), ahead = this.ground.query(this.pos.x + this.vel.x * 0.35, this.pos.y, this.pos.z + this.vel.z * 0.35, hit), land = this.pos.y - ahead.h < 5;
      let goal = clamp(Math.atan2(this.vel.y, Math.max(4, Math.hypot(this.vel.x, this.vel.z))) * 0.8, -0.6, 0.4); const h = Math.hypot(this.fwd.x, this.fwd.z) || 1; if (land) goal = lerp(goal, -Math.asin(clamp((ahead.nx * this.fwd.x + ahead.nz * this.fwd.z) / h, -0.7, 0.7)), 0.75);
      const rateP = c.shift !== 0 ? -c.shift * 1.7 : clamp((goal + 0.04 - this.pitch) * 3.2, -1.7, 1.7) * k, flat = land ? Math.atan2((ahead.nx * r.x + ahead.nz * r.z) / (Math.hypot(r.x, r.z) || 1), ahead.ny) : 0;
      this.T.addScaledVector(this.left, clamp(-(rateP - pr) * s.ixx * 7, -420 * k - 120, 420 * k + 120)); this.T.addScaledVector(this.fwd, clamp(s.izz * (22 * (st * 0.25 + flat - this.lean) - 8 * rollRate), -300 * k, 300 * k)); this.T.y -= this.ang.y * s.iyy * 2 * k;
    }
  }

  protected roll(dt: number) {
    const W = this.wheels, K = this.k, s = this.spec, q = s.quad!, h = dt / SUB, tq = this.T, solid = !q.irs; this.side = 0.5; W.forEach((w, i) => this.touch(w, K[i]));
    for (let i = 0; i < SUB; i++) {
      const F = W.map((w, j) => this.grip(w, K[j], h, w.front ? 0 : this.lastDrive / 2)), iR = s.iWheelR, iF = s.iWheelF, ax = this.axle; ax.w = (W[2].w + W[3].w) / 2; const w0 = ax.w; W[2].w -= F[2] * W[2].R / iR * h; W[3].w -= F[3] * W[3].R / iR * h; W[0].w -= F[0] * W[0].R / iF * h; W[1].w -= F[1] * W[1].R / iF * h;
      // engine drives the rear axle; its result already includes the tyre reaction, so hand over only the drive part
      const Tq = this.engineStep(h, this.thr, ax, F[2] + F[3], iR * 2), dw = ax.w - w0 + (F[2] + F[3]) * ax.R / (iR * 2) * h; W[2].w += dw; W[3].w += dw;
      // solid axle: both rear wheels are one part. Independent rear: a limited-slip coupling pulls them together
      const m = (W[2].w + W[3].w) / 2, lock = solid ? 1 : clamp(h * 60); W[2].w += (m - W[2].w) * lock; W[3].w += (m - W[3].w) * lock;
      let dF = 0; if (q.drive === 'awd') { const mf = (W[0].w + W[1].w) / 2, gap = (W[2].w + W[3].w) / 2 * s.rR - mf * s.rF; if (gap > 0.05 && this.thr > 0.02) { dF = Math.min(gap * 220, Math.max(0, Tq) * 0.5, gap / (h * (s.rR * s.rR / (2 * iR) + s.rF * s.rF / (2 * iF)))); W[0].w += dF / (2 * iF) * h; W[1].w += dF / (2 * iF) * h; const b = dF / (2 * iR) * h; W[2].w -= b; W[3].w -= b; } } // front hubs lock in when the rear spins
      W.forEach((w, j) => this.spin(w, K[j], h, w.front ? dF / 2 : (Tq - dF) / 2));
    }
    W.forEach((w, i) => this.strut(w, K[i], dt, tq));
    if (solid) { const [a, b] = [W[2], W[3]]; a.s = b.s = (a.s + b.s) / 2; a.sv = b.sv = (a.sv + b.sv) / 2; tq.addScaledVector(this.fwd, (K[2].N - K[3].N) * q.trackR / 2); } // a swingarm cannot roll, so the axle passes side load straight to the frame
    this.pair(this.front, W[0], W[1]); this.pair(this.rear, W[2], W[3]);
  }
  private pair(o: Wheel, a: Wheel, b: Wheel) {
    const m = a.load >= b.load ? a : b; for (const k of ['s', 'sv', 'w', 'angle', 'steer', 'pen', 'mud', 'depth', 'disc'] as const) o[k] = (a[k] + b[k]) / 2;
    o.load = a.load + b.load; o.brake = a.brake + b.brake; o.contact = a.contact || b.contact; o.mu = (a.mu * a.load + b.mu * b.load) / Math.max(1, o.load) || m.mu; o.mud = Math.max(a.mud, b.mud); o.slip = Math.max(a.slip, b.slip); o.slipX = m.slipX; o.slipY = m.slipY; o.abs = Math.max(a.abs, b.abs); Object.assign(o.hit, m.hit); o.point.copy(m.point); o.hub.copy(a.hub).add(b.hub).multiplyScalar(0.5);
  }
  crash(why: string) { super.crash(why === 'Low side' || why === 'Front end washed out' || why === 'Tipped over' ? 'Rolled over' : why); }
}
/** Two or four wheels, depending on the vehicle. */
export const makeVehicle = (...a: ConstructorParameters<typeof Motorcycle>) => new ((a[2] as Spec).quad ? Quad : Motorcycle)(...a);
