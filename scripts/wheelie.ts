import RAPIER from '@dimforge/rapier3d-compat';
import { flat, make } from '../tests/rig';
await RAPIER.init();
for (const id of ['kawasaki-ninja-h2','yamaha-mt-07','ducati-panigale-v4-s','honda-crf450r']) for (const lvl of [0,1]) for (const tc of [true,false]) for (const th of [0.35,0.5,0.75,1]) { const { m, run } = make(id, flat(id.includes('crf')?2:0), lvl); m.assists.tc = tc; m.reset(0,0,0,0,6); let p = 0, sl = 0, gl=0; run(3, (b) => { b.c.throttle = th; b.c.shift = -1; p = Math.max(p, b.pitch); sl = Math.max(sl, b.rear.slipX); gl=Math.max(gl,b.gLong); }); console.log(id, 'lvl', lvl, 'tc', tc, 'thr', th, 'pitch', (p*57.3).toFixed(0), 'slip', sl.toFixed(2), 'g', gl.toFixed(2), m.crashReason, 'v', m.speed.toFixed(0)); }
