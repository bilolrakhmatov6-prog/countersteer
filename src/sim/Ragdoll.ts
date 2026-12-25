import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { newHit, type GroundModel } from './Motorcycle';
import { SURF } from './surfaces';
export interface Limb { a: Vector3; b: Vector3; q: Quaternion; }
const R: Record<string, [number, number]> = { pelvis: [0.12, 14], chest: [0.14, 28], head: [0.13, 6], uaL: [0.05, 2.6], uaR: [0.05, 2.6], faL: [0.045, 2], faR: [0.045, 2], thL: [0.075, 9], thR: [0.075, 9], shL: [0.055, 5], shR: [0.055, 5] };
const J: [string, string, 'a' | 'b'][] = [['pelvis', 'chest', 'a'], ['chest', 'head', 'a'], ['chest', 'uaL', 'a'], ['chest', 'uaR', 'a'], ['uaL', 'faL', 'a'], ['uaR', 'faR', 'a'], ['pelvis', 'thL', 'a'], ['pelvis', 'thR', 'a'], ['thL', 'shL', 'a'], ['thR', 'shR', 'a']];
/** Jointed Rapier bodies that take over from the rider after a crash. */
export class Ragdoll {
  bodies: Record<string, RAPIER.RigidBody> = {}; private patch: RAPIER.Collider | null = null; private pc = new Vector3(1e9, 0, 0); private hit = newHit(); private off: Record<string, Vector3> = {}; t = 0;
  constructor(private w: RAPIER.World, private g: GroundModel, limbs: Record<string, Limb>, vel: Vector3, ang: Vector3, origin: Vector3) {
    const G = ((0x0008 << 16) | 0x0205) >>> 0;
    for (const k in limbs) { const l = limbs[k], [r, m] = R[k], c = l.a.clone().add(l.b).multiplyScalar(0.5), L = l.a.distanceTo(l.b), v = ang.clone().cross(c.clone().sub(origin)).add(vel).multiplyScalar(1 + (Math.random() - 0.5) * 0.08); v.y += 1.1;
      const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(c.x, c.y, c.z).setRotation(l.q).setLinvel(v.x, v.y, v.z).setAngvel({ x: ang.x + Math.random() - 0.5, y: ang.y, z: ang.z + Math.random() - 0.5 }).setLinearDamping(0.06).setAngularDamping(2.2).setCcdEnabled(true)); w.createCollider(RAPIER.ColliderDesc.capsule(Math.max(0.01, L / 2 - r * 0.6), r).setMass(m).setFriction(0.55).setRestitution(0.08).setCollisionGroups(G), b); this.bodies[k] = b; this.off[k] = new Vector3(0, -L / 2, 0); }
    for (const [a, b, e] of J) { const p = limbs[b][e], loc = (k: string) => { const t = this.bodies[k].translation(), q = this.bodies[k].rotation(); return p.clone().sub(t as Vector3).applyQuaternion(new Quaternion(q.x, q.y, q.z, q.w).invert()); }; w.createImpulseJoint(RAPIER.JointData.spherical(loc(a), loc(b)), this.bodies[a], this.bodies[b], true); }
  }
  pos(out = new Vector3()) { const t = this.bodies.pelvis.translation(); return out.set(t.x, t.y, t.z); }
  speed() { const v = this.bodies.pelvis.linvel(); return Math.hypot(v.x, v.y, v.z); }
  update(dt: number) {
    this.t += dt; const p = this.pos(); this.ground(p); const s = SURF[this.hit.surf]; void s;
    // muscle tone: angular velocity bleeds off so limbs do not flail; water drags
    this.g.query(p.x, p.y + 0.5, p.z, this.hit); const wet = this.hit.water > p.y; for (const k in this.bodies) { const b = this.bodies[k], a = b.angvel(), f = 1 - dt * 2.5; b.setAngvel({ x: a.x * f, y: a.y * f, z: a.z * f }, false); if (wet) { const v = b.linvel(); b.setLinvel({ x: v.x * (1 - dt * 3), y: v.y * (1 - dt * 3) + dt * 9, z: v.z * (1 - dt * 3) }, false); } }
  }
  private ground(p: Vector3) { if (Math.hypot(p.x - this.pc.x, p.z - this.pc.z) < 4 && Math.abs(p.y - this.pc.y) < 4) return; if (this.patch) this.w.removeCollider(this.patch, false); const N = 24, S = 24, h = new Float32Array((N + 1) ** 2), cx = Math.round(p.x), cz = Math.round(p.z); for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { this.g.query(cx + (i / N - 0.5) * S, p.y + 0.3, cz + (j / N - 0.5) * S, this.hit); h[i * (N + 1) + j] = this.hit.h; } this.patch = this.w.createCollider(RAPIER.ColliderDesc.heightfield(N, N, h, { x: S, y: 1, z: S }).setTranslation(cx, 0, cz).setFriction(0.6).setCollisionGroups(((0x0200 << 16) | 0x0008) >>> 0)); this.pc.copy(p); }
  get(k: string) { const b = this.bodies[k], t = b.translation(), q = b.rotation(), Q = new Quaternion(q.x, q.y, q.z, q.w); return { p: this.off[k].clone().applyQuaternion(Q).add(t as Vector3), q: Q }; }
  dispose() { for (const k in this.bodies) this.w.removeRigidBody(this.bodies[k]); if (this.patch) this.w.removeCollider(this.patch, false); }
}
