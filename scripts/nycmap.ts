/** Renders the generated city plan to a PPM for inspection. */
import { NewYork } from '../src/world/nyc'; import fs from 'fs';
const w = new NewYork(); await w.build(async () => {}); const [, , cx = '0', cz = '0', span = '10000', out = 'nyc.ppm'] = process.argv, N = 1000, b = Buffer.alloc(N * N * 3), S = +span;
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = +cx + (i / N - 0.5) * S, z = +cz + (j / N - 0.5) * S, h = w.terrain.height(x, z), l = w.terrain.dominant(w.terrain.index(x, z)); let c = h < 0 ? [40, 80, 120] : l === 0 ? [90, 150, 70] : l === 3 ? [220, 200, 140] : [60, 60, 64]; if (h > 0 && w.blockAt(x, z)) c = [170, 168, 160]; b.set(c, (j * N + i) * 3); }
const put = (x: number, z: number, c: number[]) => { const i = Math.round(((x - +cx) / S + 0.5) * N), j = Math.round(((z - +cz) / S + 0.5) * N); if (i >= 0 && j >= 0 && i < N && j < N) b.set(c, (j * N + i) * 3); };
for (let q = 0; q < w.bx.length; q += 9) { const [x, z, , hx, h, hz, a] = w.bx.slice(q, q + 7), st = S / N * 0.7; for (let u = -hx; u <= hx; u += st) for (let v = -hz; v <= hz; v += st) put(x + Math.cos(a) * u + Math.sin(a) * v, z + Math.sin(a) * u - Math.cos(a) * v, [120 + Math.min(130, h), 90, 70]); }
for (const d of w.decks) for (const p of d.path.pts) for (let u = -d.half; u <= d.half; u += S / N * 0.7) put(p.x + u, p.z, [255, 80, 40]); for (const c of w.courses) for (const p of c.path.pts) put(p.x, p.z, [255, 255, 0]);
fs.writeFileSync(out, Buffer.concat([Buffer.from(`P6\n${N} ${N}\n255\n`), b]));
