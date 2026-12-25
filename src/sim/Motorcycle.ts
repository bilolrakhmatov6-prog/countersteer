import RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp, noise2, smooth } from '../core/math';
import { torqueAt, type Spec } from './spec';
import { DIG, gripOf, SURF, Surf, type GroundState } from './surfaces';

export interface GroundHit { h: number; nx: number; ny: number; nz: number; surf: Surf; sink: number; water: number; }
export const newHit = (): GroundHit => ({ h: 0, nx: 0, ny: 1, nz: 0, surf: Surf.Asphalt, sink: 0, water: -1e9 });
/** Highest rideable surface at or just above `y`. */
export interface GroundModel { query(x: number, y: number, z: number, out: GroundHit): GroundHit; state: GroundState; wind: Vector3; }

export interface Controls { throttle: number; brake: number; front: number; clutch: number; steer: number; shift: number; up: boolean; down: boolean; stand: boolean; }
export const noControls = (): Controls => ({ throttle: 0, brake: 0, front: 0, clutch: 0, steer: 0, shift: 0, up: false, down: false, stand: false });
/** level 0 = simulation, 1 = standard, 2 = assisted */
export interface Assists { level: number; auto: boolean; abs: boolean; tc: boolean; }

export interface Wheel {
  front: boolean; R: number; s: number; sv: number; w: number; angle: number; steer: number; load: number; contact: boolean; pen: number;
  slip: number; slipX: number; slipY: number; hit: GroundHit; point: Vector3; hub: Vector3; mu: number; mud: number; depth: number; temp: number;
}
const wheel = (front: boolean, R: number): Wheel => ({ front, R, s: 0, sv: 0, w: 0, angle: 0, steer: 0, load: 0, contact: false, pen: 0, slip: 0, slipX: 0, slipY: 0, hit: newHit(), point: new Vector3(), hub: new Vector3(), mu: 1, mud: 0, depth: 0, temp: 20 });

const RHO = 1.2, GRAV = 9.81, SUB = 6, KT = 190000;
const WORLD_UP = new Vector3(0, 1, 0);
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), Fg = new Vector3(), q1 = new Quaternion(), m1 = new Matrix4(), tmpHit = newHit();
/** Magic-formula style curve normalised so that sigma = 1 is the grip peak. */
const mf = (s: number, loose: boolean) => (loose ? Math.sin(1.25 * Math.atan(3.08 * s)) : Math.sin(1.45 * Math.atan(1.88 * s)));

/**
 * Two-wheeled vehicle on a Rapier rigid body.
 *
 * The chassis is a free 6-DoF body. Each wheel is a quarter-car: an unsprung mass between a tyre spring (against the ground)
 * and a spring/damper strut (against the chassis). Tyres produce combined longitudinal / lateral / camber forces, the engine
 * drives the rear wheel through a slipping clutch and gearbox, and lean, wheelies, stoppies, slides and jumps emerge from
 * those forces. The rider is a bounded balance torque plus steering, so when tyres let go the bike genuinely falls.
 */
export class Motorcycle {
  body: RAPIER.RigidBody; front: Wheel; rear: Wheel;
  pos = new Vector3(); quat = new Quaternion(); vel = new Vector3(); ang = new Vector3();
  fwd = new Vector3(0, 0, 1); up = new Vector3(0, 1, 0); left = new Vector3(1, 0, 0);
  c: Controls = noControls(); assists: Assists = { level: 1, auto: true, abs: true, tc: true };
  gear = 1; rpm = 1000; we = 100; shiftT = 0; shiftTo = 1; running = true; clutch = 0; boost = 0; engineTemp = 60; torque = 0;
  speed = 0; lean = 0; leanRef = 0; steerAngle = 0; pitch = 0; riderShift = 0; air = 0; airTime = 0; lastAir = 0; landG = 0; gLong = 0; gLat = 0;
  crashed = false; crashReason = ''; crashVel = new Vector3(); events: string[] = []; leanLimit = 0.8; mud = 0; wet = 0; odo = 0; pop = 0; limiter = false;
  private pred = new Vector3(); private patch: RAPIER.Collider | null = null; private pc = new Vector3(1e9, 0, 0); private reverseT = 0; private uF = new Vector3(); private uR = new Vector3(0, 1, 0); private shiftHold = 0;
  colliders: RAPIER.Collider[] = [];

  constructor(public world: RAPIER.World, public ground: GroundModel, public spec: Spec, public groups = 0x0002ffff) {
    const s = spec;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setAdditionalSolverIterations(2));
    this.body.setAdditionalMassProperties(s.bodyMass, { x: 0, y: 0, z: 0 }, { x: s.ixx, y: s.iyy, z: s.izz }, { x: 0, y: 0, z: 0, w: 1 }, true);
    const mk = (d: RAPIER.ColliderDesc) => { const c = world.createCollider(d.setDensity(0).setFriction(0.45).setRestitution(0.05).setCollisionGroups(groups), this.body); this.colliders.push(c); };
    const belly = -s.cgH + s.rR * 0.95 + 0.14;
    mk(RAPIER.ColliderDesc.capsule(s.wb * 0.3, 0.13).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }).setTranslation(0, belly, 0));
    mk(RAPIER.ColliderDesc.capsule(0.3, 0.05).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }).setTranslation(0, s.bike.seat + 0.2 - s.cgH, s.wb * 0.28));
    mk(RAPIER.ColliderDesc.capsule(0.2, 0.13).setTranslation(0, s.bike.seat + 0.32 - s.cgH, -0.05));
    this.front = wheel(true, s.rF); this.rear = wheel(false, s.rR);
    this.uF.set(0, Math.cos(s.rake), -Math.sin(s.rake));
  }
  /** Hub position in the CG frame at compression s. */
  hubLocal(w: Wheel, s: number, out: Vector3): Vector3 {
    const sp = this.spec, z = (w.front ? 0.5 : -0.5) * sp.wb - sp.cgZ;
    const sag = w.front ? sp.sagF : sp.sagR, u = w.front ? this.uF : this.uR;
    return out.set(0, w.R - sp.cgH, z).addScaledVector(u, s - sag);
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
    this.gear = 1; this.shiftT = 0; this.shiftTo = 1; this.crashed = false; this.crashReason = ''; this.leanRef = 0; this.air = 0; this.we = Math.max(this.spec.idle * Math.PI / 30, 0); this.running = true; this.boost = 0;
    while (speed > 0 && this.gear < this.spec.gears && this.rear.w * this.spec.ratios[this.gear - 1] * 30 / Math.PI > this.spec.redline * 0.8) this.gear++;
    this.shiftTo = this.gear; this.we = Math.max(this.we, this.rear.w * this.spec.ratios[this.gear - 1]); this.clutch = speed > 3 ? 1 : 0; this.thr = 0; this.read(); this.pred.copy(this.vel);
  }
  read() {
    const p = this.body.translation(), r = this.body.rotation(), v = this.body.linvel(), a = this.body.angvel();
    this.pos.set(p.x, p.y, p.z); this.quat.set(r.x, r.y, r.z, r.w); this.vel.set(v.x, v.y, v.z); this.ang.set(a.x, a.y, a.z);
    this.fwd.set(0, 0, 1).applyQuaternion(this.quat); this.up.set(0, 1, 0).applyQuaternion(this.quat); this.left.set(1, 0, 0).applyQuaternion(this.quat);
    this.speed = this.vel.dot(this.fwd); this.pitch = Math.asin(clamp(this.fwd.y, -1, 1));
    const hl = v1.crossVectors(WORLD_UP, this.fwd); if (hl.lengthSq() > 1e-4) { hl.normalize(); const hu = v2.crossVectors(this.fwd, hl); this.lean = Math.atan2(-this.up.dot(hl), this.up.dot(hu)); }
  }
  heading() { return Math.atan2(this.fwd.x, this.fwd.z); }
  requestShift(d: number) { const t = clamp((this.shiftT > 0 ? this.shiftTo : this.gear) + d, 0, this.spec.gears); if (t !== this.gear && this.shiftT <= 0) { this.shiftTo = t; this.shiftT = Math.max(0.03, this.spec.shiftTime * (d > 0 ? 1 : 0.8)); this.events.push(d > 0 ? 'up' : 'down'); } }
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

  private suspend(w: Wheel, dt: number, torque: Vector3) {
    const sp = this.spec, u = v1.copy(w.front ? this.uF : this.uR).applyQuaternion(this.quat);
    const hub = this.hubLocal(w, w.s, w.hub).applyQuaternion(this.quat).add(this.pos);
    // wheel plane
    const wf = v2.copy(this.fwd), wl = v3.copy(this.left);
    if (w.front) { q1.setFromAxisAngle(u, -w.steer); wf.applyQuaternion(q1); wl.applyQuaternion(q1); }
    const wd = v4.crossVectors(wf, wl).normalize(); if (wd.y > 0) wd.negate();
    const rt = Math.min(sp.tireW * 0.5, w.R * 0.35), core = w.R - rt;
    let best = -1e9, bx = 0, by = 0, bz = 0; const hit = w.hit;
    for (let k = -3; k <= 3; k++) {
      const th = k * 0.34, c = Math.cos(th) * core, s = Math.sin(th) * core, px = hub.x + wd.x * c + wf.x * s, py = hub.y + wd.y * c + wf.y * s, pz = hub.z + wd.z * c + wf.z * s;
      this.ground.query(px, py + 0.35, pz, tmpHit);
      const inf = SURF[tmpHit.surf], bump = inf.rough * noise2(px * inf.freq * 2.2, pz * inf.freq * 2.2, 7) * (1 - 0.5 * this.ground.state.snow);
      const pen = (tmpHit.h + bump - tmpHit.sink * 0.75 + rt - py) * tmpHit.ny;
      if (pen > best) { best = pen; bx = px; by = py; bz = pz; Object.assign(hit, tmpHit); }
    }
    w.depth = Math.max(0, hit.water - (hub.y - w.R));
    const n = v2.set(hit.nx, hit.ny, hit.nz); // (wf no longer needed past here; recomputed below)
    w.contact = best > 0; w.pen = Math.max(0, best); w.point.set(bx - n.x * rt, by - n.y * rt, bz - n.z * rt);
    Fg.set(0, 0, 0); w.load = 0;
    const k0 = w.front ? sp.kF : sp.kR, trav = w.front ? sp.travF : sp.travR, x = w.s / trav;
    let N = 0;
    const r = v3.subVectors(w.point, this.pos), vc = v4.crossVectors(this.ang, r).add(this.vel);
    if (w.contact) {
      const vn = vc.dot(n) + w.sv * u.dot(n);
      N = Math.max(0, KT * w.pen - 900 * vn); N = Math.min(N, sp.mass * GRAV * 14);
    }
    w.load = N;
    // tyre forces
    let Fx = 0, Fy = 0, react = 0;
    const f = w.front ? new Vector3(0, 0, 1).applyQuaternion(this.quat).applyQuaternion(q1.setFromAxisAngle(u, -w.steer)) : new Vector3().copy(this.fwd);
    const wlN = w.front ? new Vector3().copy(this.left).applyQuaternion(q1).dot(n) : this.left.dot(n);
    f.addScaledVector(n, -f.dot(n)).normalize(); const l = new Vector3().crossVectors(n, f);
    const vx = vc.dot(f), vy = vc.dot(l), info = SURF[hit.surf], loose = !info.paved;
    w.mu = gripOf(sp.tire, hit.surf, this.ground.state) * (1 - 0.18 * clamp(w.mud) * (info.paved ? 1 : 0));
    if (w.depth > 0.02 && info.paved) w.mu *= 1 - clamp(w.depth * 6) * clamp((Math.abs(vx) - 12) / 25) * 0.6; // aquaplaning
    const muN = w.mu * N, kp = loose ? 0.2 : 0.11, ap = loose ? 0.22 : 0.13, v0 = 2.2, den = Math.max(Math.abs(vx), v0);
    const camber = clamp(wlN, -0.95, 0.95), tanC = camber / Math.sqrt(1 - camber * camber);
    // camber thrust: equivalent slip that yields N*tan(camber), limited by grip
    const cs = Math.sign(tanC) * Math.tan(Math.asin(Math.min(0.95, Math.abs(tanC) * 0.96 / Math.max(0.05, w.mu))) / (loose ? 1.25 : 1.45)) / (loose ? 3.08 : 1.88);
    const sy = -vy / den / ap - cs;
    const h = dt / SUB, iw = w.front ? sp.iWheelF : sp.iWheelR;
    let bt = w.front ? this.brakeF : this.brakeR; const thr = this.thr;
    if (this.assists.abs && Math.abs(vx) > 1.5) bt = Math.min(bt, muN * w.R * 0.93 * Math.sqrt(Math.max(0.05, 1 - mf(Math.min(1, Math.abs(sy)), loose) ** 2)) + 4);
    for (let i = 0; i < SUB; i++) {
      const sx = (w.w * w.R - vx) / den, sgx = sx / kp, sig = Math.hypot(sgx, sy) || 1e-6;
      if (this.assists.abs && bt > 0 && sx < -0.16 && Math.abs(vx) > 2.5) bt *= 0.72;
      const F = muN * mf(sig, loose) / sig; let fx = F * sgx; const fy = F * sy;
      // never let tyre force overshoot the slip it is resisting
      const fxMax = Math.abs(w.w * w.R - vx) / (h * w.R * w.R / iw) + Math.abs(bt + this.lastDrive) / w.R; fx = clamp(fx, -fxMax, fxMax);
      let dT = 0;
      if (!w.front) {
        dT = this.engineStep(h, thr, w, fx);
      } else w.w += -fx * w.R / iw * h;
      const bstep = (bt + N * info.crr * w.R * 0.25) / iw * h, before = w.w; w.w = Math.abs(w.w) <= bstep ? 0 : w.w - Math.sign(w.w) * bstep;
      react += dT + (w.w - before) * iw / h;
      Fx += fx; Fy += fy; w.slipX = sx; w.slipY = sy * ap; w.slip = sig;
    }
    Fx /= SUB; Fy /= SUB; react /= SUB;
    // rolling resistance, deep mud / sand plough, water
    const sink = hit.sink * clamp(N / (sp.mass * 4)), plough = N * (info.crr + sink * 0.5) * clamp(vx / 1.5, -1, 1) + sink * 110 * vx;
    const wd2 = clamp(w.depth, 0, 1), drag = 0.5 * 1000 * wd2 * sp.tireW * 1.1 * vx * Math.abs(vx) * 0.35 + wd2 * 240 * vx;
    const soft = clamp(hit.sink * 14), dig = !w.front && soft > 0 ? DIG[sp.tire] * soft * N * Math.tanh((w.w * w.R - vx) / 5) : 0; Fx += dig; react += dig * w.R; w.w -= dig * w.R / iw * dt * 0.5;
    Fx -= clamp(plough + drag, -sp.mass * 9, sp.mass * 9);
    if (w.depth > 0.25) { const b = (w.depth - 0.25) * 900; torque.addScaledVector(this.left, 0); this.F.y += b; }
    if (w.contact) Fg.copy(n).multiplyScalar(N).addScaledVector(f, Fx).addScaledVector(l, Fy);
    else Fg.copy(f).multiplyScalar(w.depth > 0 ? Fx : 0);
    // unsprung mass: implicit damper, progressive spring, bump stop
    const ks = k0 * w.s * (1 + 0.55 * x * x) + (x > 0.88 ? k0 * 9 * (w.s - trav * 0.88) : 0), c = (w.front ? sp.cF : sp.cR) * (w.sv < 0 ? sp.reb : 1), mu = w.front ? sp.unsprF : sp.unsprR;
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
    if (w.contact && (hit.surf === Surf.Mud || (hit.surf === Surf.Dirt && this.ground.state.wet > 0.35))) w.mud = Math.min(1, w.mud + dt * 0.12 * Math.min(1, spd / 6)); else if (w.contact) w.mud = Math.max(0, w.mud - dt * 0.012 * Math.min(1, spd / 10));
    if (w.depth > 0.05) w.mud = Math.max(0, w.mud - dt * 0.4);
  }
  private F = new Vector3(); private T = new Vector3(); private brakeF = 0; private brakeR = 0; private thr = 0; private lastDrive = 0; private avgLoad = 1000;

  /** Engine + clutch + gearbox + rear wheel for one substep. Returns torque delivered to the wheel. */
  private engineStep(h: number, thr: number, w: Wheel, fx: number): number {
    const s = this.spec, iw = s.iWheelR, rpm = this.we * 30 / Math.PI, ratio = this.shiftT > 0 || this.gear === 0 ? 0 : s.ratios[this.gear - 1];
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
    if (this.shiftT > 0 && this.shiftTo > 0 && this.running) this.we += (Math.max(s.idle * Math.PI / 30, w.w * s.ratios[this.shiftTo - 1]) - this.we) * Math.min(1, h * 26); // rev match
    let we = this.we + te / s.iEng * h, ww = w.w - fx * w.R / iw * h, T = 0;
    if (ratio > 0) {
      T = (we - ww * ratio) / (h * (1 / s.iEng + ratio * ratio / iw)); const cap = s.clutchCap * this.clutch; T = clamp(T, -cap * 0.35, cap);
      we -= T / s.iEng * h; ww += T * ratio * 0.95 / iw * h;
    }
    this.we = clamp(we, 0, s.redline * 1.12 * Math.PI / 30); w.w = ww; this.lastDrive = T * ratio;
    return T * ratio * 0.95;
  }

  pre(dt: number) {
    const s = this.spec, c = this.c, A = this.assists, m = s.mass;
    this.read(); this.updatePatch();
    this.F.set(0, 0, 0); this.T.set(0, 0, 0);
    const on = !this.crashed, gF = this.front.contact, gR = this.rear.contact, grounded = gF || gR, v = this.speed, av = Math.abs(v);
    // ---- gearbox
    if (this.shiftT > 0) { this.shiftT -= dt; if (this.shiftT <= 0) this.gear = this.shiftTo; }
    this.shiftHold = Math.max(0, this.shiftHold - dt);
    if (on) { if (c.up) { this.requestShift(1); this.shiftHold = 1.2; } if (c.down) { this.requestShift(-1); this.shiftHold = 1.2; } } c.up = c.down = false;
    this.rpm = this.we * 30 / Math.PI;
    if (A.auto && on && this.shiftT <= 0 && this.shiftHold <= 0 && this.gear > 0 && s.gears > 1 && gR && c.clutch < 0.3) {
      const wr = this.rear.w * 30 / Math.PI, r = this.rpm / s.redline, upAt = lerp(0.6, Math.min(0.955, s.hpRpm * 1.04 / s.redline), c.throttle);
      const real = Math.max(0, v) / this.rear.R * 30 / Math.PI * s.ratios[this.gear - 1] / s.redline;
      if (r > upAt && real > upAt * 0.92 && this.gear < s.gears) this.requestShift(1);
      else if (this.gear > 1) { const lower = Math.max(wr, Math.max(0, v) / this.rear.R * 30 / Math.PI) * s.ratios[this.gear - 2] / s.redline; if (lower < Math.min(upAt * 0.82, lerp(0.42, 0.72, c.throttle))) this.requestShift(-1); }
    }
    // ---- throttle with traction / wheelie control
    let thr = on ? c.throttle : 0;
    if (A.tc && gR && this.gear > 0) { // predictive traction control: keep drive force inside what the leaned tyre has left
      const rw = this.rear, paved = SURF[rw.hit.surf].paved, room = Math.sqrt(Math.max(0.12, 1 - mf(Math.min(1, Math.abs(rw.slipY) / (paved ? 0.13 : 0.22)), !paved) ** 2)), slack = (paved ? 1.05 : 1.3 + clamp(rw.hit.sink * 14) * 1.2) * [1.2, 1, 0.85][A.level];
      this.avgLoad = damp(this.avgLoad, rw.load, 9, dt); const cap = rw.mu * Math.max(this.avgLoad, m * 2) * rw.R * room * slack / (Math.max(1, torqueAt(s, this.rpm, this.boost)) * s.ratios[this.gear - 1]);
      thr = Math.min(thr, cap); if (rw.slipX > (paved ? 0.2 : 0.5 + rw.hit.sink * 14) && av > 1.5) thr *= clamp(1 - (rw.slipX - (paved ? 0.2 : 0.5)) * 1.5, 0.3, 1);
    }
    if (A.level > 0 && !gF && gR && this.pitch > 0.12) { const lim = (A.level === 2 ? 0.14 : 0.2) + Math.max(0, -c.shift) * 0.6; const rel = this.pitch + this.pitchRate() * 0.28; thr *= clamp(1 - (rel - lim) * 5, 0, 1); }
    this.thr = damp(this.thr, thr, s.ev ? 14 : 22, dt); if (thr < this.thr - 0.35 && this.rpm > s.redline * 0.55 && !s.ev) this.pop = 1; this.pop = Math.max(0, this.pop - dt * 2.5);
    this.boost = damp(this.boost, this.thr * smooth(0.25, 0.6, this.rpm / s.redline), this.thr > this.boost ? 1.6 : 5, dt);
    // ---- automatic clutch: slips at launch, opens when stopped, multiplied by the lever
    const wIn = Math.max(0, this.rear.w) * s.ratios[Math.max(0, this.gear - 1)] * 30 / Math.PI;
    let e = 1; if (!s.ev && wIn < Math.max(s.idle * 1.35, s.redline * 0.26)) e = clamp((this.rpm - s.idle * 1.05) / (s.redline * 0.42)) * (0.25 + 0.75 * this.thr) + clamp((wIn - s.idle * 0.8) / (s.idle * 0.6)) * 0.35;
    e *= 1 - clamp(c.clutch * 1.15); this.clutch = on ? damp(this.clutch, e, e > this.clutch ? 45 : 90, dt) : 0;
    // ---- brakes
    let bf = Math.max(c.front, c.brake * s.bias), br = c.brake * (1 - 0.35 * s.bias) * 0.8;
    if (A.level > 0 && !gR && gF && this.pitch < -0.08) bf *= clamp(1 - (-this.pitch - (A.level === 2 ? 0.04 : 0.06) - Math.max(0, c.shift) * 0.35 - this.pitchRate() * 0.3) * 6, 0, 1);
    if (on && av < 0.6 && c.throttle < 0.05 && c.brake < 0.05) br = Math.max(br, 0.4);
    this.brakeF = on ? bf * s.brakeF : 0; this.brakeR = on ? br * s.brakeR : 0;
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
    // ---- wheels
    this.suspend(this.front, dt, this.T); this.suspend(this.rear, dt, this.T);
    if (on) {
      const ground = this.front.contact || this.rear.contact, h = s.cgH;
      if (ground) {
        const I = s.izz + m * h * h; let tau = I * (46 * err - 11 * rollRate);
        let cap = m * GRAV * h * [0.42, 0.6, 0.85][A.level] * s.stability; if (av < 3) cap = m * GRAV * h * 0.9;
        this.T.addScaledVector(this.fwd, clamp(tau, -cap, cap));
        this.T.y -= (this.ang.y) * s.iyy * (gF && !gR ? 9 : 1.6 + 5 * c.brake * [0.3, 1, 1.4][A.level]); // tyre scrub torque
        if (gF && !gR && v > 1.5) { const va = Math.atan2(this.vel.x, this.vel.z), dh = Math.atan2(Math.sin(va - this.heading()), Math.cos(va - this.heading())); this.T.y += clamp(s.iyy * 170 * dh, -900, 900) * [0.6, 1, 1.3][A.level]; } // rider keeps a stoppie straight with the bars
        const pr = this.pitchRate();
        this.T.addScaledVector(this.left, s.riderKg * GRAV * 0.24 * this.riderShift + (gF && gR ? 0 : pr * s.ixx * (A.level ? 2.2 : 0.8)));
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
    this.riderShift = damp(this.riderShift, clamp(c.shift + clamp(-this.gLong * 0.35, -0.4, 0.4), -1, 1), 7, dt);
    // ---- aero
    const wnd = v2.copy(this.vel).sub(this.ground.wind), sp = wnd.length(); this.F.addScaledVector(wnd, -0.5 * RHO * s.cda * (this.c.throttle > 0.95 && av > 35 ? 0.9 : 1) * sp);
    // ---- paddling backwards with the feet
    if (on && c.brake > 0.5 && av < 1.6 && v < 0.3 && ground2(this)) { this.reverseT += dt; if (this.reverseT > 0.35) { this.brakeF = this.brakeR = 0; this.F.addScaledVector(this.fwd, -m * 2.2 * clamp((v + 1.5) / 0.6)); this.front.w = v / this.front.R; this.rear.w = v / this.rear.R; } } else this.reverseT = 0;
    const F = this.F, T = this.T;
    if (!Number.isFinite(F.x + F.y + F.z + T.x + T.y + T.z)) { F.set(0, 0, 0); T.set(0, 0, 0); this.front.w = this.rear.w = 0; }
    this.body.applyImpulse({ x: F.x * dt, y: F.y * dt, z: F.z * dt }, true); this.body.applyTorqueImpulse({ x: T.x * dt, y: T.y * dt, z: T.z * dt }, true);
    this.pred.copy(this.vel).addScaledVector(F, dt / s.bodyMass); this.pred.y -= GRAV * dt;
    this.gLong = damp(this.gLong, F.dot(this.fwd) / m / GRAV, 12, dt); this.gLat = damp(this.gLat, F.dot(this.left) / m / GRAV, 12, dt);
    // ---- heat
    const load = this.thr * this.rpm / s.redline, heat = s.ev ? 0.3 : 1;
    this.engineTemp += dt * (load * 4.6 * s.heat * heat + 0.35 * (this.running ? 1 : 0) - (this.engineTemp - this.ground.state.temp) * (0.0085 + 0.0011 * av) * (this.front.depth > 0.1 ? 1.5 : 1));
    // ---- air time
    if (!this.front.contact && !this.rear.contact) this.air += dt; else { if (this.air > 0.25) { this.lastAir = this.air; this.landG = clamp(-(this.pred.y - 0) / 9); this.events.push('land'); } this.air = 0; }
    this.odo += av * dt;
    const splashing = Math.max(this.front.depth, this.rear.depth); this.wet = clamp(this.wet + dt * (splashing > 0.05 ? 0.6 : this.ground.state.wet > 0.5 ? 0.05 : -0.02));
    this.mud = clamp(damp(this.mud, Math.max(this.front.mud, this.rear.mud) * 0.95, 0.12, dt) - (splashing > 0.3 ? dt * 0.15 : 0));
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
    if (why) this.crash(why);
  }
  crash(why: string) { if (this.crashed) return; this.crashed = true; this.crashReason = why; this.crashVel.copy(this.pred); this.events.push('crash'); this.running = !['Engine drowned'].includes(why); }
  dispose() { if (this.patch) this.world.removeCollider(this.patch, false); this.world.removeRigidBody(this.body); }
}
const ground2 = (m: Motorcycle) => m.rear.contact || m.front.contact;
