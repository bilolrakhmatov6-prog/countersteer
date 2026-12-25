import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { bikeById } from '../src/data/bikes';
import { stockBuild } from '../src/data/parts';
import { resolveSpec } from '../src/sim/spec';
import type { GroundModel, Motorcycle } from '../src/sim/Motorcycle';
import { makeVehicle } from '../src/sim/Quad';
import { Surf } from '../src/sim/surfaces';

export const DT = 1 / 240;
export const flat = (surf = Surf.Asphalt, h = (_x: number, _z: number) => 0, sink = 0): GroundModel => ({
  state: { wet: 0, snow: 0, temp: 20 }, wind: new Vector3(),
  query(x, _y, z, o) { const e = 0.1; o.h = h(x, z); const dx = (h(x + e, z) - h(x - e, z)) / (2 * e), dz = (h(x, z + e) - h(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz); o.nx = -dx / l; o.ny = 1 / l; o.nz = -dz / l; o.surf = surf; o.sink = sink; o.water = -1e9; return o; },
});
export function make(id: string, g = flat(), level = 1) {
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); w.timestep = DT; w.integrationParameters.numSolverIterations = 4;
  const m = makeVehicle(w, g, resolveSpec(stockBuild(bikeById(id)))); m.assists.level = level; m.reset(0, 0, 0, 0);
  const run = (t: number, f?: (m: Motorcycle, t: number) => void) => { for (let i = 0; i < t / DT; i++) { f?.(m, i * DT); m.pre(DT); w.step(); m.post(DT); } };
  return { m, run, w };
}
