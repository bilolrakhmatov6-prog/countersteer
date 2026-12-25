/** AI lap report: tsx scripts/laps.ts mx [courseId] */
import RAPIER from '@dimforge/rapier3d-compat';
import { MotocrossPark } from '../src/world/mx'; import { ForestWilds } from '../src/world/forest'; import { lap } from '../tests/worldrig';
await RAPIER.init(); const [, , map = 'mx', only] = process.argv; const w = map === 'mx' ? new MotocrossPark() : new ForestWilds(); const t0 = Date.now(); await w.build(async () => {});
console.log('built', Date.now() - t0, 'ms', 'trees', w.trees.n, 'solids', w.solids.items.length, 'decks', w.decks.length, 'water', w.water.length);
for (const c of w.courses) if (!only || only.split(',').includes(c.id)) { const s = Date.now(), r = lap(w, c.id); console.log(r.id, r.done ? 'ok' : 'DNF', r.t.toFixed(1) + 's', 'par', r.par.map((x) => x.toFixed(0)).join('/'), 'len', r.len.toFixed(0), 'grade', Math.max(...c.path.pts.map((p, i) => Math.abs(w.groundY(p.x, p.z) - w.groundY(c.path.pts[Math.max(0, i - 10)].x, c.path.pts[Math.max(0, i - 10)].z)) / (10 * c.path.step))).toFixed(2), 'crashes', r.crashes, 'air', r.air.toFixed(2), 'vmax', r.vm.toFixed(0), r.why.slice(0, 9).join(' | '), `(${Date.now() - s}ms)`); }
