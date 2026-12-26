import RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp, noise2, smooth } from '../core/math';
import type { Elec } from '../data/parts';
import { Condition } from './condition';
import { torqueAt, type Spec } from './spec';
import { DIG, gripOf, isMud, MUD, pressureGrip, SURF, Surf, type GroundState } from './surfaces';

export interface GroundHit { h: number; nx: number; ny: number; nz: number; surf: Surf; sink: number; water: number; /** 1 / radius of the obstacle under this point; 0 on open ground. */ curv: number; }
export const newHit = (): GroundHit => ({ h: 0, nx: 0, ny: 1, nz: 0, surf: Surf.Asphalt, sink: 0, water: -1e9, curv: 0 });
/** One place where the tyre bears on something. q = contact point relative to the hub, n = surface normal, pen = squash in metres, k = obstacle curvature. */
export interface Contact { q: Vector3; n: Vector3; pen: number; k: number; }
/** Highest rideable surface at or just above `y`. */
export interface GroundModel { query(x: number, y: number, z: number, out: GroundHit): GroundHit; state: GroundState; wind: Vector3; }

/** front = right-hand lever, rear = foot pedal (or handbrake), clutch = left lever. Nothing here combines the brakes. */
export interface Controls { throttle: number; front: number; rear: number; clutch: number; steer: number; shift: number; wheelie: number; reverse: number; up: boolean; down: boolean; stand: boolean; /** Kickstart held. */ kick: boolean; }
export const noControls = (): Controls => ({ throttle: 0, front: 0, rear: 0, clutch: 0, steer: 0, shift: 0, wheelie: 0, reverse: 0, up: false, down: false, stand: false, kick: false });
/** level 0 = simulation, 1 = standard, 2 = assisted. autoClutch off means the rider must work the lever and can stall. */
export interface Assists { level: number; auto: boolean; autoClutch: boolean; wheelieAssist: boolean; }

export interface Wheel {
  front: boolean; R: number; s: number; sv: number; w: number; angle: number; steer: number; load: number; contact: boolean; pen: number;
  slip: number; slipX: number; slipY: number; hit: GroundHit; point: Vector3; hub: Vector3; mu: number; mud: number; depth: number; temp: number;
  /** Lateral offset of the wheel from the centreline (+ = left), brake torque in use, disc temperature, ABS activity 0..1. */
  x: number; brake: number; disc: number; abs: number;
  /** Up to two contacts (ground and obstacle at once), rim strike this step (N), tread wear 0..1, water carried by the tread 0..1. */
  con: [Contact, Contact]; rim: number; wear: number; wet: number;
}
export const wheel = (front: boolean, R: number): Wheel => ({ front, R, s: 0, sv: 0, w: 0, angle: 0, steer: 0, load: 0, contact: false, pen: 0, slip: 0, slipX: 0, slipY: 0, hit: newHit(), point: new Vector3(), hub: new Vector3(), mu: 1, mud: 0, depth: 0, temp: 20, x: 0, brake: 0, disc: 20, abs: 0, con: [{ q: new Vector3(), n: new Vector3(0, 1, 0), pen: 0, k: 0 }, { q: new Vector3(), n: new Vector3(0, 1, 0), pen: 0, k: 0 }], rim: 0, wear: 0, wet: 0 });

const RHO = 1.2, SUB = 6; export const GRAV = 9.81;
/** Per-wheel scratch shared by the contact, tyre and suspension phases of a step. */
class Ctx { n = new Vector3(); f = new Vector3(); l = new Vector3(); r = new Vector3(); u = new Vector3(); N = 0; vx = 0; den = 1; kp = 1; ap = 1; sy = 0; loose = false; muN = 0; bt = 0; react = 0; Fx = 0; Fy = 0; crr = 0; iw = 1; abs = false; }
const WORLD_UP = new Vector3(0, 1, 0);
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), Fg = new Vector3(), q1 = new Quaternion(), m1 = new Matrix4(), tmpHit = newHit(), hitB = newHit();
const SN = 13, sp3 = new Float64Array(SN * 8);
/** Magic-formula style curve normalised so that sigma = 1 is the grip peak. */
export const mf = (s: number, loose: boolean) => (loose ? Math.sin(1.25 * Math.atan(3.08 * s)) : Math.sin(1.45 * Math.atan(1.88 * s)));

/**
 * Two-wheeled vehicle on a Rapier rigid body. Quad.ts reuses the engine, clutch, brakes and tyres for four wheels.
 *
 * The chassis is a free 6-DoF body. Each wheel is a quarter-car: an unsprung mass between a tyre spring (against the ground)
 * and a spring/damper strut (against the chassis). Tyres produce combined longitudinal / lateral / camber forces, the engine
 * drives the rear wheel through a slipping clutch and gearbox, and lean, wheelies, stoppies, slides and jumps emerge from
 * those forces. The rider is a bounded balance torque plus steering, so when tyres let go the bike genuinely falls.
 */
export { Ctx, SUB };
export class Motorcycle {
  body: RAPIER.RigidBody; front: Wheel; rear: Wheel;
  pos = new Vector3(); quat = new Quaternion(); vel = new Vector3(); ang = new Vector3();
  fwd = new Vector3(0, 0, 1); up = new Vector3(0, 1, 0); left = new Vector3(1, 0, 0);
  c: Controls = noControls(); assists: Assists = { level: 1, auto: true, autoClutch: true, wheelieAssist: true }; el: Elec;
  /** Where the real controls are right now: levers and pedal 0..1 travel. The models and the rider's hands read these. */
  lever = 0; pedal = 0; clutchLever = 0; wheelies = false; balance = 0; cranking = 0; shiftDir = 1; shiftN = 0; wheels: Wheel[] = []; riderLat = 0; cvtR = 0; tcOn = 0;
  gear = 1; rpm = 1000; we = 100; shiftT = 0; shiftTo = 1; running = true; clutch = 0; boost = 0; engineTemp = 60; torque = 0;
  speed = 0; lean = 0; leanRef = 0; steerAngle = 0; pitch = 0; riderShift = 0; air = 0; airTime = 0; lastAir = 0; landG = 0; gLong = 0; gLat = 0;
  crashed = false; crashReason = ''; crashVel = new Vector3(); events: string[] = []; leanLimit = 0.8; mud = 0; wet = 0; odo = 0; pop = 0; limiter = false;
  protected pred = new Vector3(); private patch: RAPIER.Collider | null = null; private pc = new Vector3(1e9, 0, 0); protected uF = new Vector3(); protected uR = new Vector3(0, 1, 0); private shiftHold = 0;
  colliders: RAPIER.Collider[] = []; cond = new Condition();
  /** Kickstarter. kick = lever travel 0..1 (≈0.3 = on compression), kickFoot = boot on the lever 0..1, prime = how carefully it was brought up to compression. */
  kick = 0; kickFoot = 0; prime = 0; kickHeld = false; flood = 0; kicks = 0; killed = false; private stroke = 0; private kickOut = 0; rand: () => number = Math.random;

  constructor(public world: RAPIER.World, public ground: GroundModel, public spec: Spec, public groups = 0x0002ffff) {
    const s = spec;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setAdditionalSolverIterations(2));
    this.body.setAdditionalMassProperties(s.bodyMass, { x: 0, y: 0, z: 0 }, { x: s.ixx, y: s.iyy, z: s.izz }, { x: 0, y: 0, z: 0, w: 1 }, true);
    this.el = { ...s.elec }; this.uF.set(0, Math.cos(s.rake), -Math.sin(s.rake)); this.front = wheel(true, s.rF); this.rear = wheel(false, s.rR); this.shell((d) => { const c = world.createCollider(d.setDensity(0).setFriction(0.45).setRestitution(0.05).setCollisionGroups(groups), this.body); this.colliders.push(c); });
  }
  /** Collision shapes and wheel layout. */
  protected shell(mk: (d: RAPIER.ColliderDesc) => void) {
    const s = this.spec; this.wheels = [this.front, this.rear]; const belly = -s.cgH + s.rR * 0.95 + 0.14;
    mk(RAPIER.ColliderDesc.capsule(s.wb * 0.3, 0.13).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }).setTranslation(0, belly, 0));
    mk(RAPIER.ColliderDesc.capsule(0.3, 0.05).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }).setTranslation(0, s.bike.seat + 0.2 - s.cgH, s.wb * 0.28));
    mk(RAPIER.ColliderDesc.capsule(0.2, 0.13).setTranslation(0, s.bike.seat + 0.32 - s.cgH, -0.05));
  }
  /** Hub position in the CG frame at compression s. */
  hubLocal(w: Wheel, s: number, out: Vector3): Vector3 {
    const sp = this.spec, z = (w.front ? 0.5 : -0.5) * sp.wb - sp.cgZ;
    const sag = w.front ? sp.sagF : sp.sagR, u = w.front ? this.uF : this.uR;
    return out.set(w.x, w.R - sp.cgH, z).addScaledVector(u, s - sag);
  }
  reset(x: number, y: number, z: number, heading: number, speed = 0) {
    q1.setFromAxisAngle(WORLD_UP, heading);
    this.ground.query(x, y + 1, z, tmpHit);
    const n = v1.set(tmpHit.nx, tmpHit.ny, tmpHit.nz), f = v2.set(Math.sin(heading), 0, Math.cos(heading)); f.addScaledVector(n, -f.dot(n)).normalize();
    m1.makeBasis(v3.crossVectors(n, f), n, f); q1.setFromRotationMatrix(m1);
    this.body.setTranslation({ x: x + n.x * this.spec.cgH, y: tmpHit.h + n.y * (this.spec.cgH + 0.03), z: z + n.z * this.spec.cgH }, true);
    this.body.setRotation(q1, true); this.body.setLinvel({ x: f.x * speed, y: f.y * speed, z: f.z * speed }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.body.resetForces(true); this.body.resetTorques(true);
    this.front.s = this.spec.sagF; this.rear.s = this.spec.sagR; this.front.sv = this.rear.sv = 0; this.front.w = speed / this.front.R; this.rear.w = speed / this.rear.R;
    this.gear = 1; this.shiftT = 0; this.shiftTo = 1; this.lever = this.pedal = this.clutchLever = this.cranking = 0; this.pF = this.pR = 0; this.cvtR = clamp(this.spec.idle * Math.PI / 20 / Math.max(0.5, this.rear.w), this.spec.ratios[0], this.spec.cvtLow); for (const w of this.wheels) { w.disc = 60; w.abs = 0; } this.crashed = false; this.crashReason = ''; this.leanRef = 0; this.air = 0; this.we = Math.max(this.spec.idle * Math.PI / 30, 0); this.running = true; this.boost = 0; this.kick = this.kickFoot = this.stroke = 0; this.kickHeld = false; this.killed = false; this.flood = 0;
    while (speed > 0 && this.gear < this.spec.gears && this.rear.w * this.spec.ratios[this.gear - 1] * 30 / Math.PI > this.spec.redline * 0.8) this.gear++;
    if (!this.assists.autoClutch && speed < 1 && !this.spec.ev && !this.spec.cvt) this.gear = 0; // a manual clutch starts in neutral
    this.shiftTo = this.gear; this.we = Math.max(this.we, this.gear && !this.spec.cvt ? this.rear.w * this.spec.ratios[this.gear - 1] : 0); this.clutch = speed > 3 ? 1 : 0; this.thr = 0; this.read(); this.pred.copy(this.vel);
  }
  read() {
    const p = this.body.translation(), r = this.body.rotation(), v = this.body.linvel(), a = this.body.angvel();
    this.pos.set(p.x, p.y, p.z); this.quat.set(r.x, r.y, r.z, r.w); this.vel.set(v.x, v.y, v.z); this.ang.set(a.x, a.y, a.z);
    this.fwd.set(0, 0, 1).applyQuaternion(this.quat); this.up.set(0, 1, 0).applyQuaternion(this.quat); this.left.set(1, 0, 0).applyQuaternion(this.quat);
    this.speed = this.vel.dot(this.fwd); this.pitch = Math.asin(clamp(this.fwd.y, -1, 1));
    const hl = v1.crossVectors(WORLD_UP, this.fwd); if (hl.lengthSq() > 1e-4) { hl.normalize(); const hu = v2.crossVectors(this.fwd, hl); this.lean = Math.atan2(-this.up.dot(hl), this.up.dot(hu)); }
  }
  heading() { return Math.atan2(this.fwd.x, this.fwd.z); }
  requestShift(d: number) {
    if (this.spec.cvt || this.shiftT > 0) return; const t = clamp(this.gear + d, 0, this.spec.gears); if (t === this.gear) return;
    // without the clutch or a quickshifter the dogs only slide in once the load is off them
    const dry = !this.assists.autoClutch && this.clutchLever < 0.45 && !this.spec.quick && this.gear > 0 && this.thr > 0.25;
    this.shiftTo = t; this.shiftDir = d; this.shiftN++; this.shiftT = Math.max(0.03, this.spec.shiftTime * (d > 0 ? 1 : 0.8)) * (dry ? 2.8 : 1); this.events.push(d > 0 ? 'up' : 'down'); if (dry) this.events.push('grind');
  }
  /** Gear ratio from crank to wheel at this instant. */
  ratioNow() { return this.spec.cvt ? this.cvtR : this.gear > 0 ? this.spec.ratios[this.gear - 1] : 0; }
  /** −1..1: hips back as the front wheel meets a log, forward once the rear has to climb it. */
  bump = 0;
  private overObstacle() { const k = (w: Wheel) => Math.max(...w.con.map((q) => (q.pen > 0 && q.k > 1.5 && q.n.y < 0.985 ? 1 : 0))), f = k(this.front), r = k(this.rear); this.bump += ((f ? -1 : r ? 1 : 0) - this.bump) * (f || r ? 0.12 : 0.012); return this.bump * 0.4; }
  /** Kill switch when running, starter button when not. */
  ignition() { if (this.running) { this.running = false; this.killed = true; this.events.push('kill'); } else if (this.cranking <= 0 && this.stroke <= 0) { this.killed = false; if (this.spec.starter === 'kick') { this.events.push('kickonly'); return; } if (!this.assists.autoClutch && this.gear > 0 && this.clutchLever < 0.5) { this.events.push('needclutch'); return; } this.cranking = this.spec.ev ? 0.15 : 0.55 + clamp((60 - this.engineTemp) / 60) * 0.6 + this.flood * 0.5; this.events.push('starter'); } }
  get hasKick() { return this.spec.starter === 'kick' || this.spec.starter === 'both'; }
  /**
   * Working the kickstarter. Hold: the boot swings the lever out and eases it down until the piston comes up on compression.
   * Release: a full stroke. Whether it fires depends on the priming, the throttle, engine temperature and a flooded cylinder.
   */
  kickInput(held: boolean, dt: number) {
    if (!this.hasKick || this.crashed) { this.kickHeld = false; return; } const s = this.spec, still = this.vel.length() < 1.6;
    if (this.stroke > 0) { // leg drives the lever through
      this.stroke -= dt; this.kick = Math.min(1, this.kick + dt / 0.17); this.kickFoot = 1;
      if (this.stroke <= 0) this.kickResult();
    } else if (held && still && !this.running && this.cranking <= 0) {
      if (!this.kickHeld) { if (!this.assists.autoClutch && this.gear > 0 && this.clutchLever < 0.5) { this.events.push('needclutch'); return; } this.kickHeld = true; this.prime = 0; this.killed = false; this.events.push('kickout'); }
      this.kickFoot = Math.min(1, this.kickFoot + dt / 0.28); if (this.kickFoot > 0.95) { const was = this.kick; this.kick = Math.min(0.3, this.kick + dt * 0.55); this.prime = this.kick / 0.3; if (was < 0.3 && this.kick >= 0.3) this.events.push('tdc'); }
    } else if (this.kickHeld) { this.kickHeld = false; if (this.kickFoot > 0.6 && still && !this.running) { this.stroke = 0.2; this.kicks++; this.events.push('kick'); } }
    else { this.kick = Math.max(0, this.kick - dt * 3.2); if (this.running || !held) this.kickFoot = Math.max(0, this.kickFoot - dt * 2.6); }
    this.flood = Math.max(0, this.flood - dt * 0.012); void s;
  }
  private kickResult() {
    const s = this.spec, thr = this.c.throttle, warm = clamp((this.engineTemp - 25) / 45), big = clamp((s.bike.cc / (s.bike.layout === 'single2t' || s.bike.layout === 'single' ? 1 : 2) - 200) / 300);
    if (this.flood > 0.5 && thr > 0.8) { this.flood *= 0.35; this.we = 40; this.events.push('kickfail'); return; } // wide open throttle clears a flooded cylinder
    let p = 0.12 + 0.68 * this.prime ** 1.5 + 0.16 * warm - big * 0.1 * (1 - this.prime); p *= 1 - this.flood * 0.85; if (thr > 0.35) { p *= 0.5; this.flood = clamp(this.flood + 0.3); } else if (thr > 0.02) p += 0.08; else this.flood = clamp(this.flood + 0.04);
    this.we = Math.max(this.we, 45); if (this.rand() < Math.min(0.97, p)) { this.running = true; this.kicks = 0; this.we = s.idle * Math.PI / 30 * (1.25 + thr); this.events.push('fire'); }
    else if (big > 0.5 && this.prime < 0.5 && this.rand() < 0.35) { this.kick = 0.1; this.events.push('kickback'); } else this.events.push('kickfail');
  }
  /** Keep a small heightfield under the bike so bodywork collides with terrain. */
  private updatePatch() {
    if (Math.hypot(this.pos.x - this.pc.x, this.pos.z - this.pc.z) < 7 && Math.abs(this.pos.y - this.pc.y) < 6) return;
    if (this.patch) this.world.removeCollider(this.patch, false);
    const N = 24, size = 36, h = new Float32Array((N + 1) * (N + 1)), cx = Math.round(this.pos.x / 1.5) * 1.5, cz = Math.round(this.pos.z / 1.5) * 1.5;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { this.ground.query(cx + (i / N - 0.5) * size, this.pos.y, cz + (j / N - 0.5) * size, tmpHit); h[i * (N + 1) + j] = tmpHit.h; }
    // Rapier heightfields are column-major with rows along Z
    this.patch = this.world.createCollider(RAPIER.ColliderDesc.heightfield(N, N, h, { x: size, y: 1, z: size }).setTranslation(cx, 0, cz).setFriction(0.5).setCollisionGroups(this.patchGroups()));
    this.pc.copy(this.pos);
  }
  private patchGroups() { return ((0x0100 << 16) | (this.groups >>> 16)) >>> 0; }

  /** Phase 1: find the ground, tyre deflection, grip and slip angle. */
  protected touch(w: Wheel, x: Ctx) {
    const sp = this.spec, u = x.u.copy(w.front ? this.uF : this.uR).applyQuaternion(this.quat);
    const hub = this.hubLocal(w, w.s, w.hub).applyQuaternion(this.quat).add(this.pos);
    // wheel plane
    const wf = v2.copy(this.fwd), wl = v3.copy(this.left);
    if (w.front) { q1.setFromAxisAngle(u, -w.steer); wf.applyQuaternion(q1); wl.applyQuaternion(q1); }
    const wd = v4.crossVectors(wf, wl).normalize(); if (wd.y > 0) wd.negate();
    const rt = Math.min(sp.tireW * 0.5, w.R * 0.35), core = w.R - rt;
    const hit = w.hit, half = this.fine ? 6 : 3, stp = this.fine ? 0.18 : 0.34, pr = w.front ? sp.tpF : sp.tpR, kt = sp.kt * Math.pow(pr, 0.8);
    let best = -1e9, bx = 0, by = 0, bz = 0, cnt = 0;
    for (let k = -half; k <= half; k++) {
      const th = k * stp, c = Math.cos(th) * core, s = Math.sin(th) * core, px = hub.x + wd.x * c + wf.x * s, py = hub.y + wd.y * c + wf.y * s, pz = hub.z + wd.z * c + wf.z * s;
      this.ground.query(px, py + 0.35, pz, tmpHit);
      const inf = SURF[tmpHit.surf], bump = inf.rough * (0.7 + 0.3 * pr) * noise2(px * inf.freq * 2.2, pz * inf.freq * 2.2, 7) * (1 - 0.5 * this.ground.state.snow);
      const pen = (tmpHit.h + bump - tmpHit.sink * 0.75 + rt - py) * tmpHit.ny;
      const o = cnt++ * 8; sp3[o] = pen; sp3[o + 1] = px; sp3[o + 2] = py; sp3[o + 3] = pz; sp3[o + 4] = tmpHit.nx; sp3[o + 5] = tmpHit.ny; sp3[o + 6] = tmpHit.nz; sp3[o + 7] = tmpHit.curv;
      if (pen > best) { best = pen; bx = px; by = py; bz = pz; Object.assign(hit, tmpHit); }
    }
    // a tyre wraps over an obstacle: the ground and the log (or both walls of a rut) can carry load at the same time
    const [A, B] = w.con; let pB = 0, oB = -1; A.pen = Math.max(0, best); A.k = hit.curv; A.n.set(hit.nx, hit.ny, hit.nz); A.q.set(bx, by, bz).sub(hub).addScaledVector(A.n, A.pen - rt); B.pen = 0;
    if (best > 0) { for (let i = 0; i < cnt; i++) { const o = i * 8, p = sp3[o]; if (p <= 0) continue; const q = p * Math.min(1, (1 - (sp3[o + 4] * hit.nx + sp3[o + 5] * hit.ny + sp3[o + 6] * hit.nz)) * 6); if (q > pB) { pB = q; oB = o; } }
      if (oB >= 0 && pB > 0.0005) { B.pen = pB; B.k = sp3[oB + 7]; B.n.set(sp3[oB + 4], sp3[oB + 5], sp3[oB + 6]); B.q.set(sp3[oB + 1], sp3[oB + 2], sp3[oB + 3]).sub(hub).addScaledVector(B.n, sp3[oB] - rt); } else pB = 0; }
    w.depth = Math.max(0, hit.water - (hub.y - w.R));
    const n = x.n.set(hit.nx, hit.ny, hit.nz); // (wf no longer needed past here; recomputed below)
    w.contact = best > 0; w.pen = Math.max(0, best); w.point.set(bx - n.x * rt, by - n.y * rt, bz - n.z * rt);
    if (pB > 0) { const f = pB / (pB + best); n.multiplyScalar(best).addScaledVector(B.n, pB); w.pen = n.length(); n.normalize(); hitB.nx = B.q.x + hub.x - B.n.x * sp3[oB]; hitB.ny = B.q.y + hub.y - B.n.y * sp3[oB]; hitB.nz = B.q.z + hub.z - B.n.z * sp3[oB]; w.point.x += (hitB.nx - w.point.x) * f; w.point.y += (hitB.ny - w.point.y) * f; w.point.z += (hitB.nz - w.point.z) * f; }
    w.load = 0; w.rim = 0; let N = 0;
    const r = x.r.subVectors(w.point, this.pos), vc = v4.crossVectors(this.ang, r).add(this.vel);
    if (w.contact) {
      const vn = vc.dot(n) + w.sv * u.dot(n);
      N = Math.max(0, kt * w.pen - 900 * vn); const lim = rt * 1.15; if (w.pen > lim) { w.rim = kt * 2.5 * (w.pen - lim); N += w.rim; } // the rim meets the ground N = Math.min(N, sp.mass * GRAV * 14);
    }
    w.load = N;
    const f = x.f; if (w.front) f.set(0, 0, 1).applyQuaternion(this.quat).applyQuaternion(q1.setFromAxisAngle(u, -w.steer)); else f.copy(this.fwd);
    const wlN = w.front ? v1.copy(this.left).applyQuaternion(q1).dot(n) : this.left.dot(n);
    f.addScaledVector(n, -f.dot(n)).normalize(); const l = x.l.crossVectors(n, f);
    const vx = vc.dot(f), vy = vc.dot(l), info = SURF[hit.surf], loose = !info.paved;
    w.mu = gripOf(sp.tire, hit.surf, this.ground.state) * (1 - 0.18 * clamp(w.mud) * (info.paved ? 1 : 0)) * pressureGrip(pr, hit.surf) * (1 - w.wear * (info.paved ? 0.1 + 0.3 * this.ground.state.wet : 0.24));
    if (w.depth > 0.02 && info.paved) w.mu *= 1 - clamp(w.depth * 6) * clamp((Math.abs(vx) - 12) / 25) * 0.6; // aquaplaning
    const muN = w.mu * N, kp = loose ? 0.2 : 0.11, ap = (loose ? 0.22 : 0.13) * (1 + 0.35 * (1 - pr)), v0 = 2.2, den = Math.max(Math.abs(vx), v0);
    const camber = clamp(wlN, -0.95, 0.95) * (sp.quad ? 0.12 : 1), tanC = camber / Math.sqrt(1 - camber * camber);
    // camber thrust: equivalent slip that yields N*tan(camber), limited by grip
    const cs = Math.sign(tanC) * Math.tan(Math.asin(Math.min(0.95, Math.abs(tanC) * 0.96 / Math.max(0.05, w.mu))) / (loose ? 1.25 : 1.45)) / (loose ? 3.08 : 1.88);
    const sy = -vy / den / ap - cs;
    x.N = N; x.vx = vx; x.den = den; x.kp = kp; x.ap = ap; x.sy = sy; x.loose = loose; x.muN = muN; x.crr = info.crr * (info.paved ? 1 + 0.7 * (1 / pr - 1) : 1 + 0.25 * (pr - 1)); x.iw = w.front ? sp.iWheelF : sp.iWheelR; x.Fx = x.Fy = x.react = 0;
    // ABS watches wheel slip and bleeds pressure off, then lets it back in several times a second
    let bt = w.brake; x.abs = (w.front ? this.el.absF : this.el.absR) && Math.abs(vx) > 1.5; if (x.abs && bt > 0) { const cap = muN * w.R * [0.8, 0.92, 1][this.el.absLevel] * Math.sqrt(Math.max(0.05, 1 - mf(Math.min(1, Math.abs(sy)), loose) ** 2)) + 4; if (bt > cap) { w.abs = 1; bt = cap * (1 - [0.16, 0.09, 0.04][this.el.absLevel] * (Math.sin(this.clock * 95 + (w.front ? 0 : 2)) > 0 ? 1 : 0)); } } x.bt = bt;
  }
  /** Phase 2: one tyre substep. Returns the longitudinal force before the wheel's own spin is integrated. */
  protected grip(w: Wheel, x: Ctx, h: number, drive: number) {
    const sx = (w.w * w.R - x.vx) / x.den, sgx = sx / x.kp, sig = Math.hypot(sgx, x.sy) || 1e-6; if (x.abs && x.bt > 0 && sx < -0.16 && Math.abs(x.vx) > 2.5) { x.bt *= 0.72; w.abs = 1; }
    const F = x.muN * mf(sig, x.loose) / sig; let fx = F * sgx; const fy = F * x.sy;
    // never let tyre force overshoot the slip it is resisting
    const fxMax = Math.abs(w.w * w.R - x.vx) / (h * w.R * w.R / x.iw) + Math.abs(x.bt + drive) / w.R; fx = clamp(fx, -fxMax, fxMax); x.Fx += fx; x.Fy += fy; w.slipX = sx; w.slipY = x.sy * x.ap; w.slip = sig; return fx;
  }
  /** Brake and rolling drag on the wheel's spin; dT is drive torque already applied this substep. */
  protected spin(w: Wheel, x: Ctx, h: number, dT: number) { const b = (x.bt + x.N * x.crr * w.R * 0.25) / x.iw * h, before = w.w; w.w = Math.abs(w.w) <= b ? 0 : w.w - Math.sign(w.w) * b; x.react += dT + (w.w - before) * x.iw / h; }
  /** Phase 3: drag, digging, suspension strut, and all forces into the chassis. */
  protected strut(w: Wheel, x: Ctx, dt: number, torque: Vector3) {
    const sp = this.spec, { u, n, f, l, r, vx, N } = x, hit = w.hit, k0 = (w.front ? sp.kF : sp.kR) * this.side, trav = w.front ? sp.travF : sp.travR, xs = w.s / trav, hub = w.hub; let Fx = x.Fx / SUB, Fy = x.Fy / SUB, react = x.react / SUB; const info = SURF[hit.surf];
    // rolling resistance, deep mud / sand plough, water
    const sink = hit.sink * clamp(N / (sp.mass * 4 * this.side)), md = MUD[hit.surf]?.drag ?? 1, plough = N * (x.crr + sink * 0.5 * md) * clamp(vx / 1.5, -1, 1) + sink * 110 * md * this.side * vx;
    const wd2 = clamp(w.depth, 0, 1), drag = 0.5 * 1000 * wd2 * sp.tireW * 1.1 * vx * Math.abs(vx) * 0.35 + wd2 * 240 * vx;
    const soft = clamp(hit.sink * 14), dig = !w.front && soft > 0 ? DIG[sp.tire] * soft * N * Math.tanh((w.w * w.R - vx) / 5) : 0; Fx += dig; react += dig * w.R; w.w -= dig * w.R / x.iw * dt * 0.5;
    Fx -= clamp(plough + drag, -sp.mass * 9, sp.mass * 9);
    if (w.depth > 0.25) { const b = (w.depth - 0.25) * 900; torque.addScaledVector(this.left, 0); this.F.y += b; }
    Fg.set(0, 0, 0); if (w.contact) Fg.copy(n).multiplyScalar(N).addScaledVector(f, Fx).addScaledVector(l, Fy);
    else Fg.copy(f).multiplyScalar(w.depth > 0 ? Fx : 0);
    // unsprung mass: implicit damper, progressive spring, bump stop
    const ks = k0 * w.s * (1 + 0.55 * xs * xs) + (xs > 0.88 ? k0 * 9 * (w.s - trav * 0.88) : 0), c = (w.front ? sp.cF : sp.cR) * this.side * (w.sv < 0 ? sp.reb : 1), mu = w.front ? sp.unsprF : sp.unsprR;
    const a = (Fg.dot(u) - ks - mu * GRAV * u.y) / mu;
    let sv = (w.sv + a * dt) / (1 + dt * c / mu); let s = w.s + sv * dt;
    if (s < 0) { s = 0; sv = Math.max(sv, 0); } if (s > trav * 1.04) { s = trav * 1.04; sv = Math.min(sv, 0); }
    const strut = Math.max(-0.25 * k0 * trav, ks + c * sv) + (s >= trav * 1.039 ? Math.max(0, Fg.dot(u) - ks) * 0.7 : 0);
    w.s = s; w.sv = sv; w.angle += w.w * dt;
    // forces to chassis: strut force along its axis, the rest carried rigidly by the wheel
    const along = Fg.dot(u), rc = new Vector3().subVectors(hub, this.pos);
    const P = new Vector3().copy(Fg).addScaledVector(u, -along);
    // longitudinal part acts at the hub, lateral + normal part at the contact patch
    const lon = P.dot(f), Plon = new Vector3().copy(f).multiplyScalar(lon); P.sub(Plon); P.addScaledVector(u, strut); Plon.addScaledVector(u, 0);
    this.F.add(P).add(Plon);
    torque.add(new Vector3().crossVectors(r, P)).add(new Vector3().crossVectors(rc, Plon)).addScaledVector(this.left, -react);
    // grime
    const spd = Math.abs(vx);
    const mt = MUD[hit.surf]; if (w.contact && (mt || (hit.surf === Surf.Dirt && this.ground.state.wet > 0.35))) w.mud = Math.min(1, w.mud + dt * 0.12 * (mt?.stick ?? 0.7) * Math.min(1, spd / 6)); else if (w.contact) w.mud = Math.max(0, w.mud - dt * 0.012 * Math.min(1, spd / 10));
    if (w.depth > 0.05) w.mud = Math.max(0, w.mud - dt * 0.4);
    const damp1 = w.contact ? (w.depth > 0.004 ? 1 : this.ground.state.wet * 0.7) : 0; w.wet += (damp1 - w.wet) * Math.min(1, dt * (damp1 > w.wet ? 4 : 0.25 + spd * 0.03));
  }
  /** More contact samples around the tyre: on for the player, off for distant rivals. */ fine = true;
  protected F = new Vector3(); protected T = new Vector3(); pF = 0; pR = 0; thr = 0; protected lastDrive = 0; private avgLoad = 1000; protected clock = 0; protected side = 1; private cx = [new Ctx(), new Ctx()]; private popT = 0; private autoPedal = 0; private stallT = 0; private launch = 1;

  /** Engine + clutch + gearbox + rear wheel for one substep. Returns torque delivered to the wheel. */
  protected engineStep(h: number, thr: number, w: { w: number; R: number }, fx: number, iw = this.spec.iWheelR): number {
    const s = this.spec, rpm = this.we * 30 / Math.PI, ratio = this.shiftT > 0 ? 0 : this.ratioNow();
    let te = 0;
    if (this.running) {
      const eff = this.engineTemp > 118 ? clamp(1 - (this.engineTemp - 118) / 60, 0.45, 1) : 1;
      const cut = rpm > s.redline || this.shiftT > 0 || (this.shiftT > 0 && this.shiftTo > this.gear); this.limiter = rpm > s.redline;
      te = (cut ? 0 : thr * torqueAt(s, rpm, this.boost) * eff) - (1 - (cut ? 0 : thr)) * s.engBrake * (0.25 + 0.75 * rpm / s.redline);
      if (!s.ev && rpm < s.idle) te += s.tq * 0.6 * clamp((s.idle - rpm) / 300);
      else if (!s.ev && thr < 0.02 && rpm < s.idle * 1.1) te = Math.max(te, 0);
      if (s.ev && rpm < 60 && thr < 0.02) te = 0;
    } else te = -s.engBrake * clamp(rpm / 200);
    this.torque = te;
    if (this.cranking > 0) te = Math.max(te, (260 * Math.PI / 30 - this.we) * s.iEng * 40); if (this.shiftT > 0 && this.shiftTo > 0 && this.running) this.we += (Math.max(s.idle * Math.PI / 30, w.w * s.ratios[this.shiftTo - 1]) - this.we) * Math.min(1, h * 26); // rev match
    let we = this.we + te / s.iEng * h, ww = w.w - fx * w.R / iw * h, T = 0;
    if (ratio > 0) {
      T = (we - ww * ratio) / (h * (1 / s.iEng + ratio * ratio / iw)); const cap = s.clutchCap * this.clutch; T = clamp(T, -cap * 0.35, cap);
      we -= T / s.iEng * h; ww += T * ratio * 0.95 / iw * h;
    }
    this.we = clamp(we, 0, s.redline * 1.12 * Math.PI / 30); w.w = ww; this.lastDrive = T * ratio;
    return T * ratio * 0.95;
  }

  /** Friction left in the pads: cold race compounds bite late, everything fades once the disc is past its limit. */
  private padMu(disc: number) { const s = this.spec; return lerp(s.cold, 1, smooth(50, 190, disc)) * (1 - 0.55 * smooth(s.fade, s.fade * 1.55, disc)); }
  /** Lever and pedal travel -> line pressure -> pad friction -> torque at each wheel. */
  private hydraulics(dt: number, on: boolean) {
    const s = this.spec, c = this.c, A = this.assists, E = this.el, near = (v: number, t: number) => v + clamp(t - v, -14 * dt, 14 * dt); this.lever = near(this.lever, on ? c.front : 0); this.pedal = near(this.pedal, on ? Math.max(c.rear, this.autoPedal) : 0);
    const curve = (t: number) => Math.pow(clamp((t - s.free) / (1 - s.free)), [1.7, 1.2, 0.8][E.resp]); let f = curve(this.lever), r = curve(this.pedal);
    if (E.cbs) { const k = 1 - s.bias, f0 = f; f = Math.max(f, r * s.bias * 0.62); r = Math.max(r, f0 * (0.25 + k)); }
    const bar = s.line * [0.6, 1, 1.5][E.resp]; this.pF = damp(this.pF, f, f > this.pF ? bar : 34, dt); this.pR = damp(this.pR, r, r > this.pR ? bar : 34, dt);
    // rear-lift control: part of ABS, and a light help at the assisted levels
    let ease = 1; if ((A.level > 0 || E.absF) && !this.rear.contact && this.front.contact && this.pitch < -0.08) ease = clamp(1 - (-this.pitch - (A.level === 2 ? 0.04 : A.level ? 0.06 : 0.1 + E.absLevel * 0.06) - Math.max(0, c.shift) * 0.35 - this.pitchRate() * 0.3) * 6, 0, 1);
    const hold = on && Math.abs(this.speed) < 0.6 && c.throttle < 0.05 && c.front < 0.05 && c.rear < 0.05 && !c.reverse ? 0.3 * s.brakeR : 0; // boots on the ground
    const amb = this.ground.state.temp;
    for (const w of this.wheels) { const n = this.wheels.length / 2, max = (w.front ? s.brakeF : s.brakeR) / n; w.brake = on ? (w.front ? this.pF * ease : this.pR) * max * this.padMu(w.disc) + (w.front ? 0 : hold / n) : 0; w.disc = clamp(w.disc + dt * (Math.abs(Math.min(w.brake, w.load * w.mu * w.R + 60) * w.w) * n / (w.front ? s.bheatF : s.bheatR) - (w.disc - amb) * (0.012 + 0.0016 * Math.abs(this.speed)) * (w.depth > 0.08 ? 12 : 1)), amb, 900); w.abs = Math.max(0, w.abs - dt * 6); }
  }
  /** Drive force that would just lift the front wheel, and hold it at the current pitch. */
  private liftForce(pitch: number) { const s = this.spec, m = s.mass, b = s.wb / 2 + s.cgZ - s.riderKg / m * 0.3 * -Math.min(0, this.riderShift), h = s.cgH, c = Math.cos(pitch), k = Math.sin(pitch); return m * GRAV * (b * c - h * k) / (h * c + b * k); }
  /**
   * Wheelie control. It never touches the chassis: it only does what a skilled rider's hands, feet and hips can do, which is
   * throttle, clutch, rear brake and body position. Returns the throttle to use.
   */
  private wheelieRider(dt: number, thr: number): number {
    const s = this.spec, c = this.c, gF = this.front.contact, gR = this.rear.contact, p = this.pitch, pr = this.pitchRate(); this.autoPedal = 0; this.balance = Math.atan2(s.wb / 2 + s.cgZ, s.cgH); this.popT = Math.max(0, this.popT - dt);
    if (!this.assists.wheelieAssist) return thr; const goal = this.balance * lerp(0.35, 0.72, clamp(c.throttle)), rel = p + pr * 0.3;
    if (rel > goal + 0.12 && gR) this.autoPedal = clamp((rel - goal - 0.12) * 3.2, 0, 0.9);
    if (c.throttle < 0.05) return thr;
    const F1 = torqueAt(s, this.rpm, this.boost) * this.ratioNow() * 0.95 / this.rear.R; // force at full throttle in this gear
    if (gF && p < 0.1) { // still down: full drive, and if the engine alone cannot do it, slip the clutch and let the flywheel help
      if (!s.ev && !s.cvt && this.popT <= 0 && this.speed > 0.8 && F1 < this.liftForce(0) * 1.35 && this.rpm < s.redline * 0.9) this.popT = 0.62; return thr;
    }
    const need = this.liftForce(clamp(p, 0, 1.2)) / Math.max(50, F1); return clamp(need + (goal - p) * 3.4 - pr * 1.15, 0, 1) * (0.25 + 0.75 * clamp(c.throttle * 1.4));
  }

  pre(dt: number) {
    const s = this.spec, c = this.c, A = this.assists, m = s.mass; this.clock += dt;
    this.read(); this.updatePatch();
    this.F.set(0, 0, 0); this.T.set(0, 0, 0);
    const on = !this.crashed, gF = this.front.contact, gR = this.rear.contact, grounded = gF || gR, v = this.speed, av = Math.abs(v), W = on && c.wheelie > 0.5; this.wheelies = W;
    // ---- gearbox
    if (this.shiftT > 0) { this.shiftT -= dt; if (this.shiftT <= 0) this.gear = this.shiftTo; }
    this.shiftHold = Math.max(0, this.shiftHold - dt);
    if (on) { if (c.up) { this.requestShift(1); this.shiftHold = 1.2; } if (c.down) { this.requestShift(-1); this.shiftHold = 1.2; } } c.up = c.down = false;
    this.rpm = this.we * 30 / Math.PI; const R0 = this.ratioNow();
    if (s.cvt) { const want = lerp(s.idle * 1.5, s.hpRpm * 0.98, this.thr) * Math.PI / 30, top = s.ratios[0]; this.cvtR = damp(this.cvtR, clamp(want / Math.max(0.5, this.rear.w), top, s.cvtLow), 5, dt); }
    if (A.auto && on && this.shiftT <= 0 && this.shiftHold <= 0 && this.gear > 0 && s.gears > 1 && gR && c.clutch < 0.3 && this.running) {
      const wr = this.rear.w * 30 / Math.PI, r = this.rpm / s.redline, upAt = lerp(0.6, Math.min(0.955, s.hpRpm * 1.04 / s.redline), c.throttle);
      const real = Math.max(0, v) / this.rear.R * 30 / Math.PI * s.ratios[this.gear - 1] / s.redline;
      if (r > upAt && real > upAt * 0.92 && this.gear < s.gears && !(W && !gF && r < 0.97)) this.requestShift(1);
      else if (this.gear > 1) { const lower = Math.max(wr, Math.max(0, v) / this.rear.R * 30 / Math.PI) * s.ratios[this.gear - 2] / s.redline; if (lower < (W && gF && c.throttle > 0.5 ? 0.8 : Math.min(upAt * 0.82, lerp(0.42, 0.72, c.throttle)))) this.requestShift(-1); }
    }
    // ---- throttle with traction / wheelie control
    let thr = on ? c.throttle : 0; if (W) thr = this.wheelieRider(dt, thr); else { this.autoPedal = 0; this.popT = 0; }
    if (this.el.tc && gR && R0 > 0) { // predictive traction control: keep drive force inside what the leaned tyre has left
      const rw = this.rear, paved = SURF[rw.hit.surf].paved, room = Math.sqrt(Math.max(0.12, 1 - mf(Math.min(1, Math.abs(rw.slipY) / (paved ? 0.13 : 0.22)), !paved) ** 2)), slack = (paved ? 1.05 : 1.3 + clamp(rw.hit.sink * 14) * 1.2) * [1.2, 1, 0.85][A.level] * (W ? 1.3 : 1), t0 = thr;
      this.avgLoad = damp(this.avgLoad, rw.load, 9, dt); const cap = rw.mu * Math.max(this.avgLoad, m * 2) * rw.R * room * slack / (Math.max(1, torqueAt(s, this.rpm, this.boost)) * R0);
      thr = Math.min(thr, cap); if (rw.slipX > (paved ? 0.2 : 0.5 + rw.hit.sink * 14) && av > 1.5) thr *= clamp(1 - (rw.slipX - (paved ? 0.2 : 0.5)) * 1.5, 0.3, 1); this.tcOn = thr < t0 * 0.85 && av > 1 ? 1 : Math.max(0, this.tcOn - dt * 5);
    } else this.tcOn = 0;
    if (A.level > 0 && !W && !gF && gR && this.pitch > 0.12) { const lim = (A.level === 2 ? 0.14 : 0.2) + Math.max(0, -c.shift) * 0.6; const rel = this.pitch + this.pitchRate() * 0.28; thr *= clamp(1 - (rel - lim) * 5, 0, 1); }
    this.thr = damp(this.thr, thr, s.ev ? 14 : 22, dt); if (thr < this.thr - 0.35 && this.rpm > s.redline * 0.55 && !s.ev) this.pop = 1; this.pop = Math.max(0, this.pop - dt * 2.5);
    this.boost = damp(this.boost, this.thr * smooth(0.25, 0.6, this.rpm / s.redline), this.thr > this.boost ? 1.6 : 5, dt);
    // ---- clutch: the lever opens the plates progressively through a friction zone in the middle of its travel
    const wIn = Math.max(0, this.rear.w) * R0 * 30 / Math.PI, hasLever = !s.ev && !s.cvt, slip = this.popT > 0.47;
    let e = 1; const helper = s.cvt || A.autoClutch; if (!s.ev && helper && wIn < Math.max(s.idle * 1.35, s.redline * 0.26)) e = clamp((this.rpm - s.idle * 1.05) / (s.redline * 0.42)) * (0.25 + 0.75 * this.thr) + clamp((wIn - s.idle * 0.8) / (s.idle * 0.6)) * 0.35;
    this.launch = damp(this.launch, hasLever && helper ? 1 - clamp(e) : 0, 9, dt); const dip = hasLever && this.shiftT > 0 && !s.quick && helper ? 0.8 : 0, tgt = !hasLever || !on ? 0 : Math.max(c.clutch, slip ? 1 : 0, dip, this.launch * 0.85); // the rider's own fingers do the automatic clutch work too
    this.clutchLever += clamp(tgt - this.clutchLever, -12 * dt, 16 * dt); const pull = hasLever ? Math.max(c.clutch, slip ? this.clutchLever : 0) : 0; e *= 1 - smooth(0.25, 0.72, pull); this.clutch = on ? damp(this.clutch, e, e > this.clutch ? 45 : 90, dt) : 0;
    this.kickInput(c.kick, dt);
    // ---- starter and stalling. With the clutch out and the wheel turning, a stalled engine bump-starts
    if (!this.running && on && hasLever && !this.killed && this.cranking <= 0 && this.gear > 0 && this.clutch > 0.6 && wIn > s.idle * 0.75 && gR) { this.running = true; this.events.push('fire'); }
    if (this.cranking > 0) { this.cranking -= dt; if (this.cranking <= 0 && on) { this.running = true; this.we = Math.max(this.we, s.idle * Math.PI / 30); this.events.push('fire'); } }
    if (this.running && on && !helper && hasLever && this.gear > 0 && this.shiftT <= 0 && this.clutch > 0.35 && this.rpm < s.idle * 0.42) { this.stallT += dt; if (this.stallT > 0.09) { this.running = false; this.stallT = 0; this.events.push('stall'); } } else this.stallT = 0;
    this.hydraulics(dt, on);
    this.ride(dt, on, gF, gR, grounded, v, av);
    const wb = !W ? 0 : c.throttle > 0.05 || !gF ? -1 + (A.wheelieAssist ? clamp((this.pitch + this.pitchRate() * 0.25 - this.balance * 0.72) * 3, 0, 1.5) : 0) : -0.4; // hips go back to lift, forward to catch it
    this.riderShift = damp(this.riderShift, clamp((W ? wb : 0) + c.shift + (this.fine && Math.abs(c.shift) < 0.1 && !W ? this.overObstacle() : 0) + clamp(-this.gLong * 0.35, -0.4, 0.4), -1, 1), 7, dt);
    // ---- aero
    const wnd = v2.copy(this.vel).sub(this.ground.wind), sp = wnd.length(); this.F.addScaledVector(wnd, -0.5 * RHO * s.cda * (this.c.throttle > 0.95 && av > 35 ? 0.9 : 1) * sp);
    // ---- feet down and rear brake held while the engine is being started
    if (on && !this.running && grounded && av < 1.6 && c.reverse < 0.5) { this.F.addScaledVector(this.fwd, -m * clamp(v * 9, -3, 3)); this.clutch = 0; for (const w of this.wheels) w.w = damp(w.w, 0, 8, dt); }
    // ---- paddling backwards with the feet
    if (on && c.reverse > 0.5 && av < 3.2 && v < 0.5 && grounded) { const top = s.quad ? 3 : 1.5; this.F.addScaledVector(this.fwd, -m * 2.2 * clamp((v + top) / 0.6)); for (const w of this.wheels) w.w = v / w.R; } 
    const F = this.F, T = this.T;
    if (!Number.isFinite(F.x + F.y + F.z + T.x + T.y + T.z)) { F.set(0, 0, 0); T.set(0, 0, 0); this.front.w = this.rear.w = 0; }
    this.body.applyImpulse({ x: F.x * dt, y: F.y * dt, z: F.z * dt }, true); this.body.applyTorqueImpulse({ x: T.x * dt, y: T.y * dt, z: T.z * dt }, true);
    this.pred.copy(this.vel).addScaledVector(F, dt / s.bodyMass); this.pred.y -= GRAV * dt;
    this.gLong = damp(this.gLong, F.dot(this.fwd) / m / GRAV, 12, dt); this.gLat = damp(this.gLat, F.dot(this.left) / m / GRAV, 12, dt);
    // ---- heat
    const load = this.thr * this.rpm / s.redline, heat = s.ev ? 0.3 : 1;
    this.engineTemp += dt * (load * 4.6 * s.heat * heat + 0.35 * (this.running ? 1 : 0) - (this.engineTemp - this.ground.state.temp) * (0.0085 + 0.0011 * av) * (1 - 0.35 * this.cond.clog) * (this.front.depth > 0.1 ? 1.5 : 1));
    // ---- air time
    if (!this.front.contact && !this.rear.contact) this.air += dt; else { if (this.air > 0.25) { this.lastAir = this.air; this.landG = clamp(-(this.pred.y - 0) / 9); this.events.push('land'); } this.air = 0; }
    this.odo += av * dt;
  }
  /** Rider balance, steering and wheels. Four-wheelers replace this. */
  protected ride(dt: number, on: boolean, gF: boolean, gR: boolean, grounded: boolean, v: number, av: number) {
    const s = this.spec, c = this.c, A = this.assists, m = s.mass;
    // ---- balance and steering
    const n = this.rear.contact ? this.rear.hit : this.front.hit, right = v1.copy(this.left).negate(); right.y = 0; right.normalize();
    const bank = grounded ? Math.atan2(n.nx * right.x + n.nz * right.z, n.ny) : 0; // + when the surface itself leans us right
    const mu = Math.min(this.front.contact ? this.front.mu : 9, this.rear.contact ? this.rear.mu : 9), muU = mu > 8 ? 1 : mu;
    const muLat = A.level ? muU * Math.sqrt(Math.max(0.2, 1 - Math.min(1, Math.abs(this.gLong) / Math.max(0.2, muU)) ** 2 * 0.85)) : muU; // braking and driving eat into cornering grip
    const gripLean = Math.atan(muLat * [1.15, 0.86, 0.76][A.level]);
    const st = clamp(c.steer, -1, 1), lim = clamp(Math.min(s.maxLean, gripLean) + clamp(bank * Math.sign(st), 0, 0.6), 0.05, 1.08);
    const lowV = Math.atan(v * v * Math.tan(s.steerMax) / (s.wb * GRAV));
    this.leanLimit = Math.max(0.05, Math.min(lim, lowV)); const target = st * this.leanLimit;
    const rate = s.leanRate * lerp(3.4, 2.2, clamp(av / 55)); this.leanRef += clamp(target - this.leanRef, -rate * dt, rate * dt); this.leanRef = damp(this.leanRef, target, 3.2 * s.leanRate, dt);
    const rollRate = this.ang.dot(this.fwd), err = this.leanRef - this.lean;
    const coord = Math.atan(s.wb * GRAV * Math.tan(clamp(this.lean, -1.1, 1.1)) / Math.max(v * v, 12)) * Math.cos(this.lean);
    const crawl = 1 - smooth(1.5, 4.5, av);
    let steer = lerp(coord, st * s.steerMax, crawl) - clamp(err, -0.3, 0.3) * 0.03 * smooth(5, 12, av);
    // rider counter-steers slides: point the front wheel along the direction of travel
    const slide = av > 4 ? Math.atan2(this.vel.dot(this.left), Math.max(3, v)) : 0; steer -= clamp(slide, -0.65, 0.65) * smooth(3, 7, av); // trail: the front wheel casters toward the direction of travel
    steer = clamp(steer, -s.steerMax, s.steerMax);
    this.steerAngle += clamp(damp(this.steerAngle, steer, 16, dt) - this.steerAngle, -7 * dt, 7 * dt); this.front.steer = this.steerAngle;
    this.roll(dt);
    if (on) {
      const ground = this.front.contact || this.rear.contact, h = s.cgH;
      if (ground) {
        const I = s.izz + m * h * h; let tau = I * (46 * err - 11 * rollRate);
        let cap = m * GRAV * h * [0.42, 0.6, 0.85][A.level] * s.stability; if (av < 3) cap = m * GRAV * h * 0.9; else if (gF && this.front.brake > 0 && this.front.w * this.front.R < v * 0.3) cap *= [0.06, 0.16, 0.4][A.level]; // a locked front wheel cannot steer, and steering is what holds a motorcycle up
        this.T.addScaledVector(this.fwd, clamp(tau, -cap, cap));
        this.T.y -= (this.ang.y) * s.iyy * (gF && !gR ? 9 : 1.6 + 5 * Math.max(this.pF, this.pR) * [0.3, 1, 1.4][A.level]); // tyre scrub torque
        if (gF && !gR && v > 1.5) { const va = Math.atan2(this.vel.x, this.vel.z), dh = Math.atan2(Math.sin(va - this.heading()), Math.cos(va - this.heading())); this.T.y += clamp(s.iyy * 170 * dh, -900, 900) * [0.6, 1, 1.3][A.level]; } // rider keeps a stoppie straight with the bars
        const pr = this.pitchRate();
        this.T.addScaledVector(this.left, s.riderKg * GRAV * 0.3 * this.riderShift + (gF && gR ? 0 : pr * s.ixx * (A.level ? 2.2 : 0.8)));
      } else {
        // airborne: the rider can only exchange angular momentum with the bike
        const k = [0.45, 0.8, 1.15][A.level], pr = this.pitchRate(), rf = v2.set(this.fwd.x, 0, this.fwd.z).normalize();
        let goal = clamp(Math.atan2(this.vel.y, Math.max(4, Math.hypot(this.vel.x, this.vel.z))) * 0.8, -0.6, 0.4);
        this.ground.query(this.pos.x + this.vel.x * 0.35, this.pos.y, this.pos.z + this.vel.z * 0.35, tmpHit);
        if (this.pos.y - tmpHit.h < 5) goal = lerp(goal, -Math.asin(clamp(tmpHit.nx * rf.x + tmpHit.nz * rf.z, -0.7, 0.7)), 0.75);
        const want = c.shift !== 0 ? -c.shift * 1.9 : clamp((goal + 0.05 - this.pitch) * 3.2, -1.7, 1.7) * k;
        this.T.addScaledVector(this.left, clamp(-(want - pr) * s.ixx * 7, -420 * k - 120, 420 * k + 120));
        this.T.addScaledVector(this.fwd, clamp(s.izz * (30 * (st * 0.5 - this.lean) - 9 * rollRate), -260 * k, 260 * k));
        const yr = this.ang.y, va = Math.atan2(this.vel.x, this.vel.z), dh = Math.atan2(Math.sin(va - this.heading()), Math.cos(va - this.heading()));
        this.T.y += clamp(s.iyy * (6 * (dh * 0.9 - st * 0.3) - 5 * yr), -180 * k, 180 * k);
      }
    }
  }
  /** Tyres, brakes and driveline for this step. */
  protected roll(dt: number) {
    const [f, r] = [this.front, this.rear], [a, b] = this.cx, h = dt / SUB; this.touch(f, a); this.touch(r, b);
    for (let i = 0; i < SUB; i++) { const ff = this.grip(f, a, h, 0); f.w += -ff * f.R / a.iw * h; this.spin(f, a, h, 0); const fr = this.grip(r, b, h, this.lastDrive); this.spin(r, b, h, this.engineStep(h, this.thr, r, fr)); }
    this.strut(f, a, dt, this.T); this.strut(r, b, dt, this.T);
  }
  pitchRate() { return -this.ang.dot(this.left); }

  /** After the Rapier step: detect impacts that would throw the rider. */
  post(dt: number) {
    this.read(); if (this.crashed) return;
    const dv = v1.copy(this.vel).sub(this.pred).length(), tol = [6.5, 8.5, 11][this.assists.level];
    const up = this.up.y; let why = '';
    if (dv > tol) why = 'Impact';
    else if (dv > 0.15 && Math.abs(this.lean) > 1.08 && this.vel.length() > 2) why = this.front.slip > this.rear.slip ? 'Front end washed out' : 'Low side';
    else if (up < 0.18 && this.air < 0.15) why = 'Tipped over';
    else if (this.pitch > 1.3 && this.air < 0.1) why = 'Looped out';
    else if (this.pitch < -1.25 && this.air < 0.1) why = 'Over the bars';
    else if ((this.front.s >= this.spec.travF * 1.035 || this.rear.s >= this.spec.travR * 1.035) && Math.max(this.front.load, this.rear.load) > this.spec.mass * GRAV * [9, 13, 18][this.assists.level] * (1 + 0.45 * clamp((this.spec.travF - 0.13) / 0.18))) why = 'Landed too hard';
    else if (Math.min(this.front.depth, this.rear.depth) > 1.05) why = 'Engine drowned';
    this.cond.step(this, dt); if (this.wheels.some((w) => w.rim > 0)) this.wheels.forEach((w) => { if (w.rim > 6000) this.events.push('rim'); }); if (why) this.crash(why);
  }
  crash(why: string) { if (this.crashed) return; this.crashed = true; this.crashReason = why; this.crashVel.copy(this.pred); this.cond.hit(clamp(this.lean / 0.7, -1, 1), this.pred.length(), why === 'Over the bars' || why === 'Impact'); this.events.push('crash'); this.running = !['Engine drowned'].includes(why); }
  /** Steering input that follows a path of curvature k (+ = right) at speed v. Used by the AI riders. */
  steerFor(k: number, v: number) { return Math.atan(Math.max(v * v, 6) * k / GRAV) / this.leanLimit; }
  dispose() { if (this.patch) this.world.removeCollider(this.patch, false); this.world.removeRigidBody(this.body); }
}

