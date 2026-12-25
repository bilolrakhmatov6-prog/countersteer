import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { clamp } from '../core/math';
import { bikeById } from '../data/bikes';
import { stockBuild, type Build } from '../data/parts';
import { defaultOutfit, type Outfit } from '../data/outfit';
import { BikeModel } from '../render/bike';
import { RiderModel } from '../render/rider';
import { Motorcycle, newHit } from '../sim/Motorcycle';
import { Ragdoll } from '../sim/Ragdoll';
import { resolveSpec, type Spec } from '../sim/spec';
import type { World } from '../world/World';
import type { RideState, RiderCard } from '../net/Net';
const tq = new THREE.Quaternion(), tv = new THREE.Vector3(), sp = new THREE.Vector3(), sq = new THREE.Quaternion();
/** One simulated motorcycle with its visual model, rider and crash state. */
export class Rider {
  moto: Motorcycle; model: BikeModel; man: RiderModel; rag: Ragdoll | null = null; crashT = 0; visible = true;
  constructor(private rapier: RAPIER.World, private world: World, private scene: THREE.Scene, public build: Build, outfit: Outfit, detail: number, public player: boolean, public name = '') { const spec = resolveSpec(build); this.moto = new Motorcycle(rapier, world, spec, 0x0002ffff); this.model = new BikeModel(build, detail, player); this.man = new RiderModel(outfit, spec.bike.cat, detail); scene.add(this.model.root); this.model.body.add(this.man.root); }
  reset(x: number, y: number, z: number, yaw: number, v = 0) { this.mount(); this.moto.reset(x, y, z, yaw, v); this.crashT = 0; }
  private mount() { if (!this.rag) return; this.rag.dispose(); this.rag = null; this.man.root.position.set(0, 0, 0); this.man.root.quaternion.identity(); this.man.root.scale.setScalar(1); this.model.body.add(this.man.root); }
  private throwOff() { const m = this.moto, e = this.man.endpoints(); this.rag = new Ragdoll(this.rapier, this.world, e, m.crashVel.clone(), m.ang.clone(), m.pos.clone()); this.scene.add(this.man.root); this.man.root.position.set(0, 0, 0); this.man.root.quaternion.identity(); }
  pre(dt: number) { this.moto.pre(dt); this.rag?.update(dt); }
  post(dt: number) { this.moto.post(dt); if (this.moto.crashed) { this.crashT += dt; if (!this.rag) this.throwOff(); } }
  /** left: unsimulated remainder of the frame, used to extrapolate so motion stays smooth at any refresh rate. */
  frame(dt: number, time: number, left: number, lights: number, mph: boolean) {
    const m = this.moto; sp.copy(m.pos); sq.copy(m.quat); m.pos.addScaledVector(m.vel, left); const w = m.ang.length() * left; if (w > 1e-6) m.quat.premultiply(tq.setFromAxisAngle(tv.copy(m.ang).normalize(), w)); this.model.sync(m, dt, { lights, mph }); if (this.rag) this.man.fromBodies((s) => this.rag!.get(s)); else this.man.sync(m, this.model, dt, time, 0); m.pos.copy(sp); m.quat.copy(sq); this.model.root.updateMatrixWorld(true);
  }
  focus(out: THREE.Vector3) { if (this.rag) return this.rag.pos(out); return out.setFromMatrixPosition(this.model.root.matrixWorld).addScaledVector(this.moto.up, 0.25); }
  dispose() { this.mount(); this.moto.dispose(); this.model.dispose(); this.man.dispose(); }
}
/** A replayed or networked motorcycle: no physics, only interpolated state. */
export class Puppet {
  model: BikeModel; man: RiderModel; spec: Spec; s: Motorcycle; target = { p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), at: 0 }; private first = true; label: THREE.Sprite | null = null; done = 0; dead = false; map = '';
  constructor(private scene: THREE.Scene, public build: Build, public outfit: Outfit, detail: number, public name = '', public ghost = false) {
    this.spec = resolveSpec(build); this.model = new BikeModel(build, detail, false); this.man = new RiderModel(outfit, this.spec.bike.cat, detail); this.model.body.add(this.man.root); const sf = this.spec, wh = () => ({ s: 0, sv: 0, w: 0, angle: 0, steer: 0, load: sf.mass * 4.9, contact: true, slip: 0, slipX: 0, slipY: 0, hit: newHit(), point: new THREE.Vector3(), mud: 0, depth: 0, R: sf.rR });
    this.s = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, 1), left: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0), spec: sf, front: { ...wh(), s: sf.sagF, R: sf.rF }, rear: { ...wh(), s: sf.sagR }, steerAngle: 0, lean: 0, speed: 0, rpm: 1200, gear: 1, mud: 0, wet: 0, c: { throttle: 0, brake: 0, front: 0, clutch: 0, steer: 0, shift: 0, stand: true, up: false, down: false }, air: 0, lastAir: 0, landG: 0, gLong: 0, riderShift: 0, crashed: false, pitch: 0 } as unknown as Motorcycle;
    if (ghost) this.model.root.traverse((o) => { const me = o as THREE.Mesh; if (!me.isMesh) return; me.castShadow = false; me.receiveShadow = false; me.material = GHOST; }); else if (name) this.label = nameTag(name); if (this.label) scene.add(this.label); scene.add(this.model.root);
  }
  set(r: RideState, now: number) { this.map = r.m; const t = this.target; t.p.fromArray(r.p); t.v.fromArray(r.v); t.q.fromArray(r.q).normalize(); t.at = now; const s = this.s; s.steerAngle = clamp(r.s, -0.9, 0.9); s.lean = r.l; s.rpm = r.r; s.c.throttle = r.th; s.gear = r.g; s.riderShift = clamp(r.sh, -1, 1); s.crashed = !!r.cr; s.front.s = clamp(r.w[0], 0, this.spec.travF); s.rear.s = clamp(r.w[1], 0, this.spec.travR); if (this.first) { this.first = false; s.pos.copy(t.p); s.quat.copy(t.q); } }
  frame(dt: number, time: number, now: number, lights: number) { const s = this.s, t = this.target, age = clamp((now - t.at) / 1000, 0, 0.45); tv.copy(t.p).addScaledVector(t.v, age); if (s.pos.distanceTo(tv) > 25) s.pos.copy(tv); else { s.pos.addScaledVector(t.v, dt); s.pos.lerp(tv, 1 - Math.exp(-dt * 10)); } s.quat.slerp(t.q, 1 - Math.exp(-dt * 14)); this.pose(dt, time, t.v, lights); this.dead = now - t.at > 4000; }
  pose(dt: number, time: number, v: THREE.Vector3, lights: number) { const s = this.s; s.vel.copy(v); s.fwd.set(0, 0, 1).applyQuaternion(s.quat); s.speed = v.dot(s.fwd); for (const w of [s.front, s.rear]) w.angle += s.speed / w.R * dt; this.model.sync(s, dt, { lights }); this.man.sync(s, this.model, dt, time, 0); if (this.label) this.label.position.copy(s.pos).y += 1.55; }
  show(v: boolean) { this.model.root.visible = v; if (this.label) this.label.visible = v; }
  dispose() { this.model.dispose(); this.man.dispose(); this.label?.material.map?.dispose(); this.label?.material.dispose(); this.label?.removeFromParent(); }
}
const GHOST = new THREE.MeshBasicMaterial({ color: '#cfe6ee', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
function nameTag(n: string) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d')!; x.font = '600 34px "Saira Condensed",sans-serif'; const w = Math.min(248, x.measureText(n).width + 28); x.fillStyle = 'rgba(12,13,15,.72)'; x.beginPath(); x.roundRect(128 - w / 2, 8, w, 48, 8); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 128, 34, 230); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true, fog: false })); s.scale.set(1.9, 0.475, 1); return s; }
export function cardBuild(c: RiderCard | null): Build { const b = stockBuild(bikeById(c?.bike ?? '')); if (c) { b.parts = { ...c.parts } as Build['parts']; const col = /^#[0-9a-f]{6}$/i; for (const k of Object.keys(b.paint) as (keyof Build['paint'])[]) { const v = c.paint[k]; if (typeof v !== 'string') continue; if (String(b.paint[k]).startsWith('#')) { if (col.test(v)) (b.paint as Record<string, string>)[k] = v; } else (b.paint as Record<string, string>)[k] = v; } } return b; }
export function cardOutfit(c: RiderCard | null): Outfit { const o = defaultOutfit(); if (c) for (const k of Object.keys(o) as (keyof Outfit)[]) { const v = c.outfit[k]; if (typeof v === typeof o[k] && (typeof v !== 'string' || !String(o[k]).startsWith('#') || /^#[0-9a-f]{6}$/i.test(v))) (o as unknown as Record<string, unknown>)[k] = v; } return o; }
