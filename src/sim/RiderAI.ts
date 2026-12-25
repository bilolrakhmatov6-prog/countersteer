import { clamp, damp } from '../core/math';
import type { Course } from '../world/World';
import type { Motorcycle } from './Motorcycle';

/** Drives a fully simulated motorcycle around a course using the same controls as the player. */
export class RiderAI {
  i = -1; dist = 0; stuck = 0; lane: number; private laneT = 0; best = 0; offT = 0;
  constructor(public bike: Motorcycle, public course: Course, public skill: number, lane = 0) { this.lane = lane; bike.assists = { level: 2, auto: true, autoClutch: true, wheelieAssist: true }; bike.el = { absF: true, absR: true, absLevel: 1, cbs: false, tc: true, resp: 1 }; }
  sync() { const q = this.course.path.nearest(this.bike.pos.x, this.bike.pos.z); this.i = q.i; this.stuck = 0; this.offT = 0; }
  update(dt: number, others: Motorcycle[]) {
    const b = this.bike, p = this.course.path, c = b.c; c.clutch = 0; if (b.crashed) { c.throttle = c.front = c.rear = c.steer = 0; return; }
    if (this.i < 0) this.sync(); const q = p.nearest(b.pos.x, b.pos.z, this.i, 40), prev = this.i; this.i = q.i;
    let d = (q.i - prev) * p.step; if (p.closed) { if (d > p.length / 2) d -= p.length; if (d < -p.length / 2) d += p.length; } this.dist += d;
    const v = Math.max(0, b.speed), half = this.course.width * 0.5;
    // pick a lateral line: inside of the coming corner, and around slower riders
    this.laneT -= dt; let want = this.lane * half * 0.5; const kc = p.curv[p.idx(q.i + Math.round((6 + v) / p.step))]; want -= clamp(kc * 30, -1, 1) * half * 0.35;
    for (const o of others) { if (o === b || o.crashed) continue; const dx = o.pos.x - b.pos.x, dz = o.pos.z - b.pos.z, al = dx * b.fwd.x + dz * b.fwd.z, la = dx * b.left.x + dz * b.left.z; if (al > 0 && al < 7 + v * 0.35 && Math.abs(la) < 1.3) want += la > 0 ? -1.7 : 1.7; }
    want = clamp(want, -half + 0.9, half - 0.9); this.off = damp(this.off, want, 1.6, dt);
    const L = 3 + v * 0.52, tgt = p.at(((q.i * p.step + L) % p.length + p.length) % p.length), T = p.closed ? tgt : p.at(Math.min(p.length, q.i * p.step + L));
    const tx = T.x + T.tz * this.off - b.pos.x, tz = T.z - T.tx * this.off - b.pos.z, hd = b.heading(), a = Math.atan2(tx, tz) - hd, al = Math.atan2(Math.sin(a), Math.cos(a)), D = Math.hypot(tx, tz) || 1;
    const k = -2 * Math.sin(al) / D; // + = right
    c.steer = b.air > 0.1 ? 0 : clamp(b.steerFor(k, v), -0.94, 0.94); if (v < 2.5) c.steer = clamp(-al * 1.6, -1, 1);
    let vt = 1e9; const ahead = Math.round((2 + v * 0.35) / p.step); for (let j = 0; j <= ahead; j += 2) vt = Math.min(vt, this.course.speed[p.idx(q.i + j)] + j * p.step * 0.25); vt *= this.skill * (Math.abs(q.lat) > half * 1.6 ? 0.6 : 1) * clamp(b.rear.mu / 0.8 + 0.12, 0.55, 1);
    if (Math.abs(al) > 0.8) vt = Math.min(vt, 5); if (Math.max(b.front.hit.sink, b.rear.hit.sink) > 0.08) vt = Math.max(vt, 9);
    const e = vt - v; c.throttle = e > 0 ? clamp(0.25 + e * 0.42) : clamp(0.2 + e * 0.2); const br = b.air > 0.05 ? 0 : e < -0.9 ? clamp(-e * 0.17, 0, 0.85) * (1 - 0.75 * clamp(Math.abs(b.lean) / 0.8)) : 0; if (b.air > 0.05) c.throttle = 0.3; c.front = br * 0.82; c.rear = br * 0.72;
    c.shift = v < 5 && c.throttle > 0.6 && b.pitch < 0.35 ? -0.4 : 0; c.stand = true; this.stuck = v < 0.8 ? this.stuck + dt : 0; this.offT = q.d > this.course.width + 6 ? this.offT + dt : 0;
  }
  private off = 0;
  get needsReset() { return this.stuck > 3.5 || this.offT > 4; }
}
