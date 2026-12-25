import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Surf } from '../src/sim/surfaces';
import { flat, make } from './rig';

beforeAll(async () => { await RAPIER.init(); });

describe('motorcycle dynamics', () => {
  it('stands still at its static sag', () => {
    const { m, run } = make('honda-crf450r'); run(3);
    expect(m.crashed).toBe(false); expect(Math.abs(m.speed)).toBeLessThan(0.2); expect(Math.abs(m.lean)).toBeLessThan(0.03);
    expect(m.front.s / m.spec.travF).toBeGreaterThan(0.2); expect(m.front.s / m.spec.travF).toBeLessThan(0.45);
    expect(m.front.load + m.rear.load).toBeCloseTo(m.spec.mass * 9.81, -2);
  });
  it('superbike accelerates, brakes and corners like one', () => {
    const { m, run } = make('ducati-panigale-v4-s'); let t100 = 0;
    run(12, (b, t) => { b.c.throttle = 1; if (!t100 && b.speed > 27.8) t100 = t; });
    console.log('Panigale 0-100', t100.toFixed(2), 'v12', (m.speed * 3.6).toFixed(0), 'gear', m.gear, m.crashReason);
    expect(m.crashed).toBe(false); expect(t100).toBeGreaterThan(2); expect(t100).toBeLessThan(5); expect(m.speed * 3.6).toBeGreaterThan(210);
    m.reset(0, 0, 0, 0, 27.8); const z0 = m.pos.z; run(6, (b) => { b.c.throttle = 0; b.c.front = b.c.rear = 1; }); console.log('brake 100-0 m', (m.pos.z - z0).toFixed(1), m.crashReason);
    expect(m.crashed).toBe(false); expect(m.pos.z - z0).toBeLessThan(65);
    m.c.front = m.c.rear = 0; m.reset(0, 0, 0, 0, 25); run(4, (b) => { b.c.steer = 1; b.c.throttle = b.speed < 25 ? 0.5 : 0; });
    console.log('corner lean', (m.lean * 57.3).toFixed(1), 'yaw', m.ang.y.toFixed(2), 'v', m.speed.toFixed(1), 'expected', (-9.81 * Math.tan(m.lean) / m.speed).toFixed(2), m.crashReason);
    expect(m.crashed).toBe(false); expect(m.lean).toBeGreaterThan(0.55); expect(m.ang.y).toBeLessThan(-0.2);
  });
  it('lands a jump', () => {
    const ramp = (_x: number, z: number) => (z > 40 && z < 52 ? 3 * ((z - 40) / 12) ** 1.6 : z >= 52 && z < 60 ? 3 : z >= 60 && z < 78 ? 3 * (1 - (z - 60) / 18) : 0);
    const { m, run } = make('yamaha-yz450f', flat(Surf.Dirt, ramp)); m.reset(0, 0, 10, 0, 13); let air = 0; run(6, (b) => { b.c.throttle = b.speed < 14 ? 0.6 : 0.1; air = Math.max(air, b.air); });
    console.log('air', air.toFixed(2), m.crashReason, 'v', m.speed.toFixed(1)); expect(air).toBeGreaterThan(0.4); expect(m.crashed).toBe(false);
  });
  it('front lifts in simulation mode and a panic front brake raises the rear', () => {
    const { m, run } = make('kawasaki-ninja-h2', flat(), 0); m.reset(0, 0, 0, 0, 6); let p = 0; run(3, (b) => { b.c.throttle = 1; b.c.shift = -1; p = Math.max(p, b.pitch); });
    console.log('wheelie', (p * 57.3).toFixed(0), m.crashReason); expect(p).toBeGreaterThan(0.2);
    const k = make('ktm-450-smr', flat(), 0); k.m.reset(0, 0, 0, 0, 20); let q = 0; k.run(2, (b) => { b.c.front = 1; b.c.shift = 1; q = Math.min(q, b.pitch); }); console.log('stoppie', (q * 57.3).toFixed(0), k.m.crashReason); expect(q).toBeLessThan(-0.08);
  });
  it('ice puts a hard-leaned bike on the floor, mud slows it down', () => {
    const a = make('yamaha-mt-07', flat(Surf.Ice), 0); a.m.reset(0, 0, 0, 0, 20); a.run(5, (b) => { b.c.steer = 1; b.leanRef = 0.8; }); console.log('ice', a.m.crashReason); expect(a.m.crashed).toBe(true);
    const d = make('honda-crf250r', flat(Surf.Dirt)), u = make('honda-crf250r', flat(Surf.Mud, () => 0, 0.25)); d.run(6, (b) => { b.c.throttle = 1; }); u.run(6, (b) => { b.c.throttle = 1; });
    console.log('dirt', d.m.speed.toFixed(1), 'mud', u.m.speed.toFixed(1)); expect(u.m.speed).toBeLessThan(d.m.speed * 0.75); expect(u.m.speed).toBeGreaterThan(1.5);
  });
});
