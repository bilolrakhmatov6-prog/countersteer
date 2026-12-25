import RAPIER from '@dimforge/rapier3d-compat';
import { bikeById } from '../src/data/bikes';
import { stockBuild } from '../src/data/parts';
import { Motorcycle } from '../src/sim/Motorcycle';
import { RiderAI } from '../src/sim/RiderAI';
import { resolveSpec } from '../src/sim/spec';
import { ColliderStreamer, type World } from '../src/world/World';

const BIKE: Record<string, string> = { mx: 'honda-crf450r', sx: 'yamaha-yz250f', sand: 'ktm-450-sx-f', mud: 'ktm-300-exc-hardenduro', rock: 'beta-rr-300-racing', enduro: 'ktm-500-exc-f', road: 'yamaha-yzf-r6', hill: 'kawasaki-kx450', city: 'yamaha-mt-09-sp' };
/** Let the AI ride one full lap of a course on the real physics. */
export function lap(world: World, id: string, maxT = 420, skill = 0.9) {
  const c = world.courses.find((x) => x.id === id)!, w = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 240;
  const m = new Motorcycle(w, world, resolveSpec(stockBuild(bikeById(BIKE[c.type])))), st = new ColliderStreamer(w, world), ai = new RiderAI(m, c, skill), p = c.path.at(2); m.reset(p.x, 400, p.z, Math.atan2(p.tx, p.tz)); st.update(0, [m.pos], true);
  let t = 0, crashes = 0, air = 0, vm = 0; const why: string[] = [], goal = c.path.length - 6;
  while (t < maxT && ai.dist < goal) { ai.update(1 / 240, []); m.pre(1 / 240); w.step(); m.post(1 / 240); st.update(1 / 240, [m.pos]); t += 1 / 240; air = Math.max(air, m.air); vm = Math.max(vm, m.speed);
    if (m.crashed || ai.needsReset) { crashes++; why.push(`${m.crashReason || 'stuck'}@${(ai.i * c.path.step).toFixed(0)} v${m.crashVel.length().toFixed(0)}`); const q = c.path.at(Math.min(goal, ai.i * c.path.step + 3)); m.reset(q.x, 400, q.z, Math.atan2(q.tx, q.tz), 3); ai.stuck = 0; t += 3; if (crashes > 25) break; } }
  w.free(); return { id, t, done: ai.dist >= goal, crashes, air, vm: vm * 3.6, len: c.path.length, par: c.par, why };
}
