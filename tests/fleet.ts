import RAPIER from '@dimforge/rapier3d-compat';
import { expect, it } from 'vitest';
import { BIKES } from '../src/data/bikes';
import { make } from './rig';

/** Launch, top speed and a corner for every bike in one quarter of the catalogue (sharded so files run in parallel). */
export function fleet(shard: number) {
  it(`fleet shard ${shard} launches, turns and reaches a sensible speed`, async () => {
    await RAPIER.init(); const bad: string[] = [];
    for (const b of BIKES.filter((_, i) => i % 4 === shard)) {
      const { m, run, w } = make(b.id); let t = 0; run(16, (k, s) => { k.c.throttle = 1; if (!t && k.speed > 16.7) t = s; }); const v = m.speed * 3.6, why = m.crashReason;
      m.reset(0, 0, 0, 0, 14); run(3, (k) => { k.c.throttle = k.speed < 14 ? 0.4 : 0; k.c.steer = -0.8; });
      if (why || m.crashed || v < b.top * 0.6 || v > b.top * 1.15 || (b.quad ? Math.abs(m.lean) > 0.25 : m.lean > -0.3) || m.ang.y < 0.1) bad.push(`${b.id} 0-60kmh ${t.toFixed(1)} v16 ${v.toFixed(0)}/${b.top} lean ${(m.lean * 57.3).toFixed(0)} yaw ${m.ang.y.toFixed(2)} ${why}${m.crashReason}`); w.free();
    }
    expect(bad).toEqual([]);
  }, 60000);
}
