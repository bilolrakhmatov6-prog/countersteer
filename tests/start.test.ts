import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { flat, make } from './rig';
import { BIKES, starterOf } from '../src/data/bikes';
import { Surf } from '../src/sim/surfaces';
import { noControls } from '../src/sim/Motorcycle';
import { Condition } from '../src/sim/condition';

beforeAll(async () => { await RAPIER.init(); });
const off = (id: string, g = flat()) => { const r = make(id, g); r.m.running = false; r.m.we = 0; r.m.rand = () => 0.5; return r; };
/** Hold the kick key for `hold` seconds, then let go. */
const kick = (r: ReturnType<typeof make>, hold: number, thr = 0) => { const ev: string[] = []; r.run(hold, (m) => { m.c = { ...noControls(), kick: true, throttle: thr }; ev.push(...m.events.splice(0)); }); r.run(0.7, (m) => { m.c = { ...noControls(), throttle: thr }; ev.push(...m.events.splice(0)); }); return ev; };

describe('starting', () => {
  it('every machine has the right starter', () => {
    const n = { kick: 0, electric: 0, both: 0, none: 0 }; for (const b of BIKES) { const s = starterOf(b); n[s]++; if (b.layout === 'ev') expect(s).toBe('none'); if (['superbike', 'supersport', 'touring', 'adventure'].includes(b.cat)) expect(s, b.id).toBe('electric'); }
    expect(n.kick).toBeGreaterThanOrEqual(12); expect(n.both).toBeGreaterThanOrEqual(5); expect(n.none).toBeGreaterThan(0);
  });
  it('a proper kick fires, a lazy stab does not', () => {
    for (const id of BIKES.filter((b) => ['kick', 'both'].includes(starterOf(b))).map((b) => b.id)) {
      const r = off(id), ev = kick(r, 1.3); expect(ev, id).toContain('tdc'); expect(ev, id).toContain('kick'); expect(r.m.running, id).toBe(true); r.run(0.6, (m) => { m.c = noControls(); }); expect(r.m.rpm, id).toBeGreaterThan(r.m.spec.idle * 0.6); expect(r.m.kick, id).toBe(0);
      const q = off(id), e2 = kick(q, 0.35); expect(q.m.running, id).toBe(false); expect(e2.some((x) => x === 'kickfail' || x === 'kickback'), id).toBe(true);
    }
  }, 40000);
  it('a handful of throttle floods it, wide open clears it', () => {
    const r = off('kawasaki-kx500'); for (let i = 0; i < 3; i++) if (!r.m.running) kick(r, 1.3, 0.6); expect(r.m.running).toBe(false); expect(r.m.flood).toBeGreaterThan(0.5); const f = r.m.flood; kick(r, 1.3, 1); expect(r.m.flood).toBeLessThan(f * 0.5); kick(r, 1.3); if (!r.m.running) kick(r, 1.3); expect(r.m.running).toBe(true);
  });
  it('no kicker on bikes without one, no starter button on kick-only bikes', () => {
    const a = off('yamaha-yzf-r1'); kick(a, 1.3); expect(a.m.running).toBe(false); a.m.ignition(); a.run(1.6, (m) => { m.c = noControls(); }); expect(a.m.running).toBe(true);
    const b = off('honda-cr500r'); b.m.ignition(); expect(b.m.events).toContain('kickonly'); b.run(1.6, (m) => { m.c = noControls(); }); expect(b.m.running).toBe(false);
  });
});

describe('dirt, water and wear', () => {
  const ride = (s: Surf, sink: number, t: number, st: Partial<{ wet: number; rain: number }> = {}, id = 'kawasaki-kx450') => { const g = flat(s, undefined, sink); Object.assign(g.state, st); const r = make(id, g); r.run(t, (m) => { m.c = { ...noControls(), throttle: m.speed < 9 ? 0.7 : 0.1 }; }); return r; };
  it('mud builds up gradually and thick mud faster than sandy mud', () => {
    const a = ride(Surf.Mud, 0.1, 5).m.cond.mud[1], b = ride(Surf.Mud, 0.1, 20).m.cond.mud[1]; expect(a).toBeGreaterThan(0.01); expect(b).toBeGreaterThan(a * 2); expect(b).toBeLessThan(1.001);
    const k = ride(Surf.ThickMud, 0.1, 12).m.cond, s = ride(Surf.SandyMud, 0.1, 12).m.cond; expect(k.mud[1]).toBeGreaterThan(s.mud[1]); expect(s.tone[0]).toBeGreaterThan(k.tone[0]); expect(k.rMud[0]).toBeGreaterThan(k.rMud[3]);
  });
  it('dry dirt leaves dust, not mud; tarmac leaves neither', () => { const d = ride(Surf.Dirt, 0, 20).m.cond; expect(d.dust[1]).toBeGreaterThan(0.04); expect(d.mud[1]).toBe(0); const a = ride(Surf.Asphalt, 0, 10).m.cond; expect(a.dirt).toBe(0); });
  it('rain soaks the clothes bit by bit, then they dry slower than the bike', () => {
    const r = ride(Surf.Asphalt, 0, 4, { wet: 0.9, rain: 0.8 }), c = r.m.cond, early = c.rWet[3]; expect(early).toBeGreaterThan(0.05); expect(early).toBeLessThan(0.5); r.run(25); expect(c.rWet[3]).toBeGreaterThan(0.9); r.m.ground.state.rain = 0; r.m.ground.state.wet = 0; r.run(30); expect(c.wet[3]).toBeLessThan(0.7); expect(c.rWet[3]).toBeGreaterThan(c.wet[3]); r.run(200); expect(c.rWet[3]).toBeLessThan(0.05);
  });
  it('washes, launders, repairs and survives a save', () => {
    const c = ride(Surf.Mud, 0.1, 15).m.cond; c.hit(-1, 12); expect(c.scr[0]).toBeGreaterThan(0.1); expect(c.scr[1]).toBe(0); const d = new Condition().load(JSON.parse(JSON.stringify(c.save()))); expect(d.mud[1]).toBeCloseTo(c.mud[1], 2); for (let i = 0; i < 100; i++) d.wash(0.02); expect(d.dirt).toBe(0); expect(d.rMud[0]).toBeGreaterThan(0); d.launder(); expect(d.rMud[0]).toBe(0); d.repair(); expect(d.scr[0]).toBe(0); expect(new Condition().load({ mud: 'x' } as never).mud).toEqual([0, 0, 0, 0]);
  });
  it('sliding wears the tyres', () => { const g = flat(); const r = make('yamaha-yzf-r1', g); r.m.el.tc = false; r.m.c = { ...noControls(), throttle: 1 }; r.run(6, (m) => { m.c = { ...noControls(), throttle: 1 }; }); expect(r.m.cond.tyre[1]).toBeGreaterThan(0); expect(r.m.cond.tyre[1]).toBeLessThan(0.2); });
});
