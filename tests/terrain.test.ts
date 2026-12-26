import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, flat, make } from './rig';
import { Surf } from '../src/sim/surfaces';
import type { GroundModel } from '../src/sim/Motorcycle';
import { POOL_SIZE, poolDepth, SolidHash, World, type Progress } from '../src/world/World';
import { noControls } from '../src/sim/Motorcycle';

beforeAll(async () => { await RAPIER.init(); });
/** Flat plain that uses the real World.query, so logs, roots and potholes are the game's own. */
class Plain extends World {
  id = 'mx' as const; name = 'Plain'; async build(_p: Progress) {} constructor(public base = Surf.Dirt) { super(); this.solids = new SolidHash();
    const t = { height: () => 0, cell: 1, index: () => 0, dominant: () => (base === Surf.Asphalt ? 7 : 1) }; this.terrain = t as never; }
}
const log = (w: Plain, z: number, r: number, half = 2) => w.solids.add({ x: 0, z, y: r * 0.45, hx: half, hy: r, hz: r, yaw: 0, shape: 'log', climb: true });
const cruise = (m: ReturnType<typeof make>['m'], v: number) => { m.c = { ...noControls(), throttle: m.speed < v ? 0.35 : 0, stand: true }; };

describe('obstacles and tyres', () => {
  it('climbs a log one wheel at a time, tyre squashed around it', () => {
    const g = new Plain(); log(g, 12, 0.13); const { m, run } = make('ktm-300-exc-hardenduro', g as GroundModel); m.reset(0, 0, 0, 0, 5);
    let frontUp = -1, rearUp = -1, both = 0, maxPen = 0, comp = 0, top = 0; const y0 = m.pos.y;
    run(4, (b, t) => { cruise(b, 5); if (b.front.hit.surf === Surf.Wood && frontUp < 0) frontUp = t; if (b.rear.hit.surf === Surf.Wood && rearUp < 0) rearUp = t; if (b.front.con[1].pen > 0.002) both++; if (b.front.hit.surf === Surf.Wood) { maxPen = Math.max(maxPen, b.front.pen); comp = Math.max(comp, b.front.s); } top = Math.max(top, b.pos.y); });
    expect(m.crashed).toBe(false); expect(frontUp).toBeGreaterThan(0); expect(rearUp - frontUp).toBeGreaterThan(0.15); expect(both).toBeGreaterThan(0);
    expect(maxPen).toBeGreaterThan(0.015); expect(comp).toBeGreaterThan(m.spec.sagF * 1.15); expect(top - y0).toBeGreaterThan(0.05); expect(m.pos.z).toBeGreaterThan(14);
  });
  it('gets over roots, sticks and potholes on every kind of vehicle', () => {
    for (const id of ['kawasaki-kx450', 'honda-crf110f', 'yamaha-yfz450r', 'bmw-motorrad-r-1300-gs', 'yamaha-mt-07']) {
      const g = new Plain(); g.root(0, 10, 0.2, 2, 0.06); g.root(0, 10.5, -0.2, 2, 0.05); g.branch(0, 14, 0, 2, 0.025); g.pothole(0, 18, 0.45, 0.09); g.pothole(0.5, 18, 0.45, 0.09); g.pothole(-0.5, 18, 0.45, 0.09);
      const { m, run } = make(id, g as GroundModel); m.reset(0, 0, 0, 0, 6); let dip = 0, bump = 0; run(4.5, (b) => { cruise(b, 6); dip = Math.min(dip, b.front.hit.h); bump = Math.max(bump, b.front.hit.h); });
      expect(m.crashed, id).toBe(false); expect(bump, id).toBeGreaterThan(0.02); expect(m.pos.z, id).toBeGreaterThan(20); if (!m.spec.quad) expect(dip, id).toBeLessThan(-0.01);
    }
  });
  it('tyre squash follows weight, pressure and landings', () => {
    const rest = (id: string, p: number) => { const { m, run } = make(id, flat(Surf.Dirt)); m.spec.tpF = m.spec.tpR = p; run(1.5); return m.rear.pen; };
    const n = rest('kawasaki-kx450', 1), lo = rest('kawasaki-kx450', 0.6), hi = rest('kawasaki-kx450', 1.4); expect(lo).toBeGreaterThan(n * 1.3); expect(hi).toBeLessThan(n * 0.85);
    const { m, run } = make('kawasaki-kx450', flat(Surf.Dirt)); m.reset(0, 1.4, 0, 0); m.body.setTranslation({ x: 0, y: m.pos.y + 1.6, z: 0 }, true); let peak = 0, rim = 0; run(2, (b) => { peak = Math.max(peak, b.rear.pen); rim = Math.max(rim, b.rear.rim); }); expect(peak).toBeGreaterThan(n * 3); void rim;
  });
  it('low pressure helps on loose ground and hurts on tarmac', () => {
    const stop = (id: string, s: Surf, p: number) => { const { m, run } = make(id, flat(s)); m.spec.tpF = m.spec.tpR = p; m.reset(0, 0, 0, 0, 14); let mu = 0; run(0.5, () => { mu = m.rear.mu; }); return mu; };
    expect(stop('kawasaki-kx450', Surf.Rock, 0.6)).toBeGreaterThan(stop('kawasaki-kx450', Surf.Rock, 1.3)); expect(stop('yamaha-mt-07', Surf.Asphalt, 1)).toBeGreaterThan(stop('yamaha-mt-07', Surf.Asphalt, 0.6)); expect(stop('yamaha-mt-07', Surf.Asphalt, 1)).toBeGreaterThan(stop('yamaha-mt-07', Surf.Asphalt, 1.4));
  });
  it('mud types drag and grip differently', () => {
    const dist = (s: Surf) => { const { m, run } = make('kawasaki-kx450', flat(s, undefined, 0.12)); run(4, (b) => { b.c = { ...noControls(), throttle: 1 }; }); return m.pos.z; };
    const wet = dist(Surf.Mud), thick = dist(Surf.ThickMud), sandy = dist(Surf.SandyMud), dirt = dist(Surf.Dirt); expect(thick).toBeLessThan(wet); expect(sandy).toBeGreaterThan(thick); expect(dirt).toBeGreaterThan(sandy);
  });
  it('rain puddles grow with the pool level and are where physics says', () => {
    const area = (p: number) => { let n = 0; for (let i = 0; i < 120; i++) for (let j = 0; j < 120; j++) if (poolDepth(i / 120 * POOL_SIZE, j / 120 * POOL_SIZE, p) > 0) n++; return n / 14400; };
    expect(area(0)).toBe(0); expect(area(0.5)).toBeGreaterThan(0.05); expect(area(1)).toBeGreaterThan(area(0.5) * 1.5); expect(area(1)).toBeLessThan(0.3);
    const g = new Plain(Surf.Asphalt); g.state.pool = 1; g.state.wet = 1; const { m, run } = make('yamaha-mt-07', g as GroundModel); m.reset(0, 0, 0, 0, 20); let deep = 0; run(3, (b) => { cruise(b, 20); deep = Math.max(deep, b.front.depth); }); expect(deep).toBeGreaterThan(0.01); expect(m.front.wet).toBeGreaterThan(0.4);
  });
});
void DT;
