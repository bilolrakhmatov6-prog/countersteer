/** Converts the public NYC Dept. of City Planning borough boundaries (GeoJSON) into compact game-space polygons.
 *  node scripts/make-nyc.mjs <boroughs.geojson> > src/data/nyc-land.json   (1:5 scale, metres, x = east, z = south) */
import fs from 'fs';
const LON = -73.97, LAT = 40.705, S = 5, kx = Math.cos(LAT * Math.PI / 180) * 111320 / S, kz = 111050 / S;
const pr = ([lo, la]) => [(lo - LON) * kx, -(la - LAT) * kz];
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); };
function dp(p, e) { if (p.length < 3) return p; let m = 0, k = 0; const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; for (let i = 1; i < p.length - 1; i++) { const d = L < 1e-6 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i; } } return m > e ? [...dp(p.slice(0, k + 1), e).slice(0, -1), ...dp(p.slice(k), e)] : [a, b]; }
const g = JSON.parse(fs.readFileSync(process.argv[2])), out = [];
for (const f of g.features) { const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates; for (const p of polys) { const ring = p[0].map(pr); if (area(ring) < 9000) continue; const h = ring.length >> 1, s = [...dp(ring.slice(0, h + 1), 4).slice(0, -1), ...dp(ring.slice(h), 4)]; out.push({ b: f.properties.name ?? f.properties.BoroName, p: s.flat().map((v) => Math.round(v)) }); } }
const extra = (b, pts) => out.push({ b, p: pts.map(pr).flat().map(Math.round) });
extra('New Jersey', [[-73.905, 40.93], [-73.948, 40.866], [-73.963, 40.848], [-73.985, 40.822], [-74.012, 40.785], [-74.025, 40.757], [-74.031, 40.735], [-74.037, 40.712], [-74.062, 40.688], [-74.1, 40.664], [-74.15, 40.652], [-74.2, 40.66], [-74.28, 40.66], [-74.28, 40.93]]);
extra('Long Island', [[-73.79, 40.598], [-73.79, 40.655], [-73.76, 40.72], [-73.74, 40.745], [-73.75, 40.78], [-73.735, 40.82], [-73.7, 40.85], [-73.655, 40.85], [-73.655, 40.6]]);
extra('Liberty Island', [[-74.0468, 40.6912], [-74.0425, 40.6912], [-74.0425, 40.6878], [-74.0468, 40.6878]]);
process.stdout.write(JSON.stringify({ lon: LON, lat: LAT, kx, kz, land: out }));
