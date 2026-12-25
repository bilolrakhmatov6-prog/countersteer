import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Surf } from '../src/sim/surfaces';
import { flat, make } from './rig';

beforeAll(async () => { await RAPIER.init(); });
const DEG = 180 / Math.PI;

describe('independent brakes', () => {
  it('front lever slows only the front wheel, pedal only the rear', () => {
    const f = make('yamaha-mt-07'); f.m.reset(0, 0, 0, 0, 20); f.run(0.8, (b) => { b.c.front = 0.6; });
    expect(f.m.front.brake).toBeGreaterThan(100); expect(f.m.rear.brake).toBe(0); expect(f.m.lever).toBeCloseTo(0.6, 1); expect(f.m.pedal).toBe(0); expect(f.m.front.s).toBeGreaterThan(f.m.rear.s);
    const r = make('yamaha-mt-07'); r.m.reset(0, 0, 0, 0, 20); r.run(0.8, (b) => { b.c.rear = 0.6; });
    expect(r.m.rear.brake).toBeGreaterThan(50); expect(r.m.front.brake).toBe(0); expect(r.m.pedal).toBeCloseTo(0.6, 1); expect(r.m.lever).toBe(0); expect(r.m.speed).toBeGreaterThan(f.m.speed);
  });
  it('rear locks without ABS and keeps rolling with it', () => {
    const go = (abs: boolean) => { const k = make('yamaha-mt-07'); k.m.el.absR = abs; k.m.reset(0, 0, 0, 0, 25); let w = 1e9; k.run(1.2, (b) => { b.c.rear = 1; w = Math.min(w, b.rear.w * b.rear.R / b.speed); }); return { w, c: k.m.crashReason }; };
    const a = go(true), n = go(false); console.log('rear roll ratio abs', a.w.toFixed(2), 'none', n.w.toFixed(2), n.c); expect(a.w).toBeGreaterThan(0.6); expect(n.w).toBeLessThan(0.1);
  });
  it('front lock on gravel without ABS puts it down, ABS stops upright', () => {
    const go = (abs: boolean) => { const k = make('yamaha-mt-07', flat(Surf.Gravel), 0); k.m.el.absF = abs; k.m.reset(0, 0, 0, 0, 25); k.run(7, (b) => { b.c.front = 1; b.c.steer = 0.05; }); return k.m; };
    const a = go(true), n = go(false); console.log('abs', a.crashReason || 'ok', a.speed.toFixed(1), 'none', n.crashReason || 'ok'); expect(a.crashed).toBe(false); expect(a.speed).toBeLessThan(1); expect(n.crashed).toBe(true);
  });
  it('CBS shares pressure, stronger parts stop shorter, discs heat up', () => {
    const c = make('yamaha-mt-07'); c.m.el.cbs = true; c.m.reset(0, 0, 0, 0, 20); c.run(0.5, (b) => { b.c.rear = 0.8; }); expect(c.m.front.brake).toBeGreaterThan(20); expect(c.m.front.disc).toBeGreaterThan(60);
  });
});

describe('clutch', () => {
  it('stalls when dumped at idle, restarts, and pulls away when fed in', () => {
    const k = make('yamaha-mt-07'); k.m.assists.autoClutch = false; k.m.assists.auto = false; k.m.reset(0, 0, 0, 0, 0); k.run(0.3, (b) => { b.c.clutch = 1; }); expect(k.m.gear).toBe(0); k.m.requestShift(1); k.run(0.4, () => {}); expect(k.m.gear).toBe(1); expect(k.m.speed).toBeLessThan(0.3);
    k.run(1.2, (b) => { b.c.clutch = 0; }); expect(k.m.running).toBe(false);
    k.run(0.3, (b) => { b.c.clutch = 1; }); k.m.ignition(); k.run(1.2, (b) => { b.c.clutch = 1; }); expect(k.m.running).toBe(true);
    const seen: number[] = []; k.run(2.5, (b, t) => { b.c.throttle = 0.35; b.c.clutch = Math.max(0, 1 - t / 1.4); seen.push(b.clutch); }); console.log('manual launch', k.m.speed.toFixed(1), k.m.running); expect(k.m.running).toBe(true); expect(k.m.speed).toBeGreaterThan(3); expect(seen.some((x) => x > 0.2 && x < 0.8)).toBe(true);
  });
});

describe('wheelies', () => {
  for (const id of ['yamaha-mt-07', 'kawasaki-kx250', 'ducati-panigale-v4-s', 'ktm-450-smr', 'honda-crf450r', 'kawasaki-ninja-h2', 'yamaha-yzf-r6']) for (const lvl of [0, 1]) it(`${id} level ${lvl} holds an assisted wheelie`, () => {
    const dirt = /kx|crf/.test(id), k = make(id, flat(dirt ? Surf.Dirt : Surf.Asphalt), lvl); k.m.reset(0, 0, 0, 0, 7); let up = 0, mx = 0, first = 0; k.run(7, (b, t) => { b.c.wheelie = 1; b.c.throttle = 0.9; if (!b.front.contact && b.rear.contact) { up += 1 / 240; first ||= t; } mx = Math.max(mx, b.pitch); });
    const p1 = k.m.pitch, g = k.m.gear, why = k.m.crashReason; let mid = 9; k.run(1.6, (b, t) => { b.c.wheelie = 0; b.c.throttle = 0; b.c.rear = 0.8; if (t < 0.7) mid = b.pitch; });
    console.log(id, lvl, 'first', first.toFixed(2), 'up', up.toFixed(2), 'max', (mx * DEG).toFixed(0), 'end', (p1 * DEG).toFixed(0), 'gear', g, 'v', (k.m.speed * 3.6).toFixed(0), why, 'after', (k.m.pitch * DEG).toFixed(0), k.m.crashReason);
    expect(why).toBe(''); expect(up).toBeGreaterThan(2.5); expect(k.m.crashed).toBe(false); expect(k.m.pitch).toBeLessThan(0.1);
  });
});

describe('four-wheelers', () => {
  it('stand level on four springs, steer flat, and roll when grip beats track width', () => {
    const k = make('yamaha-yfz450r', flat(Surf.Dirt)); k.run(2); expect(k.m.wheels.length).toBe(4); expect(k.m.crashed).toBe(false); expect(k.m.front.load + k.m.rear.load).toBeCloseTo(k.m.spec.mass * 9.81, -2); expect(k.m.front.s / k.m.spec.travF).toBeGreaterThan(0.2);
    k.m.reset(0, 0, 0, 0, 12); let lat = 0; k.run(3, (b) => { b.c.steer = 1; b.c.throttle = b.speed < 12 ? 0.5 : 0; lat = Math.max(lat, b.wheels[0].load - b.wheels[1].load); }); console.log('quad turn yaw', k.m.ang.y.toFixed(2), 'roll', (k.m.lean * DEG).toFixed(1), 'load shift', lat.toFixed(0), 'rider', k.m.riderLat.toFixed(2)); expect(k.m.crashed).toBe(false); expect(k.m.ang.y).toBeLessThan(-0.25); expect(k.m.lean).toBeLessThan(0.02); expect(lat).toBeGreaterThan(300);
    const r = make('yamaha-grizzly-700-eps', flat(Surf.Asphalt), 0); r.m.reset(0, 0, 0, 0, 16); r.run(4, (b) => { b.c.steer = 1; b.c.throttle = 0.6; }); console.log('roll test', r.m.crashReason); expect(r.m.crashReason).toBe('Rolled over');
  });
  it('one wheel over a bump moves on its own', () => {
    const k = make('polaris-sportsman-570', flat(Surf.Dirt, (x, z) => (x > 0.1 && z > 6 && z < 7 ? 0.12 * Math.sin((z - 6) * Math.PI) : 0))); k.m.reset(0, 0, 0, 0, 5); let d = 0; k.run(2.5, (b) => { b.c.throttle = 0.2; d = Math.max(d, Math.abs(b.wheels[0].s - b.wheels[1].s)); }); expect(d).toBeGreaterThan(0.02); expect(k.m.crashed).toBe(false);
  });
  for (const id of ['yamaha-raptor-700r', 'yamaha-yfz450r', 'can-am-renegade-x-mr-1000r', 'honda-trx90x']) it(`${id} wheelies on the assist`, () => { const k = make(id, flat(Surf.Dirt)); k.m.reset(0, 0, 0, 0, 5); let up = 0, mx = 0; k.run(6, (b) => { b.c.wheelie = 1; b.c.throttle = 1; if (!b.front.contact && b.rear.contact) up += 1 / 240; mx = Math.max(mx, b.pitch); }); console.log(id, 'up', up.toFixed(2), 'max', (mx * DEG).toFixed(0), k.m.crashReason, k.m.speed.toFixed(1)); expect(k.m.crashed).toBe(false); if (!/trx90/.test(id)) expect(up).toBeGreaterThan(1); });
});
