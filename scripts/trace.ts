/** Telemetry trace: tsx scripts/trace.ts <bike-id> <accel|brake|turn> [printEvery] [seconds] */
import RAPIER from '@dimforge/rapier3d-compat';
import { make } from '../tests/rig';
await RAPIER.init();
const [, , id = 'yamaha-mt-07', mode = 'accel', every = '60', T = '5'] = process.argv;
const { m, run } = make(id); let i = 0;
if (mode !== 'accel') m.reset(0, 0, 0, 0, mode === 'brake' ? 27.8 : 14);
run(+T, (b) => {
  if (mode === 'brake') b.c.front = b.c.rear = 1; else if (mode === 'turn') { b.c.throttle = b.speed < 14 ? 0.4 : 0; b.c.steer = -0.8; } else b.c.throttle = 1;
  if (i++ % +every === 0) console.log((i / 240).toFixed(2), 'v', b.speed.toFixed(1), 'rpm', b.rpm.toFixed(0), 'g', b.gear, 'NF', b.front.load.toFixed(0), 'NR', b.rear.load.toFixed(0), 'p', b.pitch.toFixed(2), 'slip', b.front.slipX.toFixed(2), b.rear.slipX.toFixed(2), 'lat', b.front.slipY.toFixed(2), b.rear.slipY.toFixed(2), 'st', b.steerAngle.toFixed(2), 'lean', b.lean.toFixed(2), b.leanRef.toFixed(2), 'yaw', b.ang.y.toFixed(2), b.crashReason);
});
