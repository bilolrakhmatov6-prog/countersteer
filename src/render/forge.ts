import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import { Bag, box, disc, extrude, lathe, mirror, rod, tube, v, type V3 } from './geo';

/** Shapes a workshop would make: cast covers, fastener patterns, box-section beams, finned cylinders, spline-swept hoses. */
const PI = Math.PI;
export type Circ = [z: number, y: number, r: number];
/** Outline that wraps a rubber band around circles: the shape of nearly every engine side cover. */
export function hull(c: Circ[], pad = 0, n = 22): [number, number][] {
  const p: [number, number][] = []; for (const [z, y, r] of c) for (let i = 0; i < n; i++) { const a = i / n * PI * 2; p.push([z + Math.cos(a) * (r + pad), y + Math.sin(a) * (r + pad)]); }
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (q: [number, number][]) => { const h: [number, number][] = []; for (const k of q) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], k) <= 1e-9) h.pop(); h.push(k); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
/** Polygon with rounded corners. */
export function round(pts: [number, number][], r = 0.012, k = 4): [number, number][] {
  const o: [number, number][] = [], n = pts.length; for (let i = 0; i < n; i++) { const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), q = Math.min(r, la * 0.45, lb * 0.45), s: [number, number] = [p[0] + (a[0] - p[0]) / la * q, p[1] + (a[1] - p[1]) / la * q], e: [number, number] = [p[0] + (b[0] - p[0]) / lb * q, p[1] + (b[1] - p[1]) / lb * q]; for (let j = 0; j <= k; j++) { const t = j / k, u = 1 - t; o.push([s[0] * u * u + 2 * p[0] * u * t + e[0] * t * t, s[1] * u * u + 2 * p[1] * u * t + e[1] * t * t]); } }
  return o;
}
/** Points spaced evenly along a closed outline. */
export function along(pts: [number, number][], n: number, off = 0): [number, number][] {
  const L = [0]; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const T = L[pts.length], o: [number, number][] = []; let j = 0; for (let k = 0; k < n; k++) { const d = ((k + off) / n % 1) * T; while (L[j + 1] < d) j++; if (L[j] > d) j = 0; while (L[j + 1] < d) j++; const f = (d - L[j]) / Math.max(1e-6, L[j + 1] - L[j]), a = pts[j], b = pts[(j + 1) % pts.length]; o.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)]); } return o;
}
/** Hex or socket-head bolt with washer; axis points out of the surface. */
export function bolt(p: V3, axis: V3, r = 0.0055, h = 0.006, socket = false): THREE.BufferGeometry[] {
  const a = v(axis).normalize(), at = (d: number): V3 => [p[0] + a.x * d, p[1] + a.y * d, p[2] + a.z * d]; const g = [rod(at(-0.002), at(0.0014), r * 1.45, r * 1.45, 12), rod(at(0.0012), at(h), r * (socket ? 0.95 : 1.08), r * (socket ? 0.88 : 1.02), socket ? 12 : 6)]; return g;
}
/** Bent box-section beam. sec gives half width (x), half height and corner power along the path. */
export function beam(pts: V3[], sec: (t: number) => [number, number, number?], seg = 26, nv = 16): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map(v), false, 'centripetal'), P: number[] = [], I: number[] = [], U: number[] = [], X = new THREE.Vector3(1, 0, 0), T = new THREE.Vector3(), R = new THREE.Vector3(), W = new THREE.Vector3(), p = new THREE.Vector3(), L = c.getLength();
  for (let i = 0; i <= seg; i++) { const t = i / seg; c.getPointAt(t, p); c.getTangentAt(t, T); R.copy(X).addScaledVector(T, -X.dot(T)).normalize(); W.crossVectors(T, R); const [a, b, q = 4] = sec(t), e = 2 / q; for (let j = 0; j <= nv; j++) { const th = j / nv * PI * 2, cs = Math.cos(th), sn = Math.sin(th), x = Math.sign(cs) * Math.pow(Math.abs(cs), e) * a, y = Math.sign(sn) * Math.pow(Math.abs(sn), e) * b; P.push(p.x + R.x * x + W.x * y, p.y + R.y * x + W.y * y, p.z + R.z * x + W.z * y); U.push(t * L * 4, j / nv); } }
  const w = nv + 1; for (let i = 0; i < seg; i++) for (let j = 0; j < nv; j++) { const a = i * w + j; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  for (const e of [0, seg]) { const o = P.length / 3; c.getPointAt(e / seg, p); P.push(p.x, p.y, p.z); U.push(0, 0); for (let j = 0; j < nv; j++) { const a = e * w + j; e ? I.push(a, o, a + 1) : I.push(a, a + 1, o); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const N = g.attributes.normal, q = c.getPointAt(0.5), k = Math.floor(seg / 2) * w; p.fromBufferAttribute(g.attributes.position, k).sub(q); if (p.x * N.getX(k) + p.y * N.getY(k) + p.z * N.getZ(k) < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.setIndex(I); g.computeVertexNormals(); }
  return g;
}
/** Bag that transforms whatever is added, for building a cylinder upright and then tilting it into place. */
export class Jig {
  constructor(public C: Bag, public M: THREE.Matrix4) {}
  add(mat: string, ...g: THREE.BufferGeometry[]) { for (const q of g) this.C.add(mat, q.applyMatrix4(this.M)); return this; }
  pt(p: V3): V3 { return v(p).applyMatrix4(this.M).toArray() as V3; }
  dir(p: V3): V3 { return v(p).transformDirection(this.M).toArray() as V3; }
}
/** Side cover: cast body with a stepped face, gasket line and bolts round the flange. side = +1 left, −1 right. */
export function cover(C: Bag, mat: string, c: Circ[], x: number, t: number, side: number, o: { bolts?: number; lip?: number; step?: number; gasket?: boolean; r?: number; off?: number } = {}) {
  const out = hull(c), lip = o.lip ?? 0.007, face = hull(c, -lip - 0.004); C.add(mat, extrude(out, t * 0.55, x + side * t * 0.27, 0.0025)); C.add(mat, extrude(face, t * 0.5, x + side * (t * 0.55 + (o.step ?? 0.24) * t), 0.005)); if (o.gasket !== false) C.add('gloss', extrude(hull(c, 0.0008), 0.002, x, 0));
  const n = o.bolts ?? 8; if (n) for (const [z, y] of along(hull(c, -lip * 0.62), n, o.off ?? 0.3)) { const zz = z, yy = y; C.add(mat, rod([x, yy, zz], [x + side * t * 0.62, yy, zz], 0.0085, 0.0078, 12)); C.add('zinc', ...bolt([x + side * t * 0.62, yy, zz], [side, 0, 0], o.r ?? 0.0046, 0.005, true)); }
}
/** Rounded slab lying in the xz plane: one cooling fin. */
export function slab(w: number, d: number, y: number, t: number, r: number, holes = 0): THREE.BufferGeometry {
  const s = new THREE.Shape(), a = w / 2, b = d / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  if (holes > 0) { const h = new THREE.Path(); h.absarc(0, 0, holes, 0, PI * 2, true); s.holes.push(h); } const bv = Math.min(0.0011, t * 0.3); return new THREE.ExtrudeGeometry(s, { depth: t - bv * 2, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 1, curveSegments: 5 }).rotateX(-PI / 2).translate(0, y + bv, 0);
}
/** Toothed sprocket in the yz plane with lightening holes. */
export function gear(x: number, y: number, z: number, r: number, teeth: number, t: number, holes = 6, bore = 0.012, tooth = 0.0058): THREE.BufferGeometry {
  const p: [number, number][] = []; for (let k = 0; k < teeth; k++) for (const [f, h] of [[0, 0], [0.22, 0.12], [0.36, 1], [0.5, 1], [0.64, 0.12]] as const) { const a = (k + f) / teeth * PI * 2, q = r + tooth * (h - 0.35); p.push([z + Math.cos(a) * q, y + Math.sin(a) * q]); } const hs: [number, number, number][] = [[z, y, bore]]; for (let k = 0; k < holes; k++) { const a = k / holes * PI * 2; hs.push([z + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * (holes > 5 ? 0.17 : 0.2)]); }
  return extrude(p, t, x, 0.0007, hs);
}
/** Rubber hose with spring or screw clamps where it meets the spigots. */
export function hose(C: Bag, pts: V3[], r: number, mat = 'hose', clamps = true) { C.add(mat, tube(pts, r, 22, 12)); if (!clamps) return; const c = new THREE.CatmullRomCurve3(pts.map(v), false, 'centripetal'); for (const t of [0.05, 0.95]) { const p = c.getPointAt(t), d = c.getTangentAt(t); C.add('zinc', rod(p.clone().addScaledVector(d, -0.004).toArray() as V3, p.clone().addScaledVector(d, 0.004).toArray() as V3, r * 1.07, r * 1.07, 16)); C.add('zinc', rod([p.x + d.y * r - 0.004, p.y + r * 1.1, p.z], [p.x + d.y * r + 0.006, p.y + r * 1.1, p.z], 0.0032, 0.0032, 6)); } }
export { box, clamp, disc, lathe, mirror };
/** Moulded body panel: any side-view outline (rounded, each z crossed once from bottom to top) with its surface given as depth x(z, y). Has thickness and a rolled edge. */
export function panel(outline: [number, number][], x: (z: number, y: number) => number, side: number, o: { r?: number; thick?: number; nu?: number; nv?: number } = {}): THREE.BufferGeometry {
  const p = round(outline, o.r ?? 0.035, 6), nu = o.nu ?? 34, nv = o.nv ?? 14, th = o.thick ?? 0.003, zs = p.map((q) => q[0]), z0 = Math.min(...zs), z1 = Math.max(...zs), P: number[] = [], I: number[] = [], span = (z: number) => { let a = 1e9, b = -1e9; for (let i = 0; i < p.length; i++) { const [c, d] = p[i], [e, f] = p[(i + 1) % p.length]; if ((c <= z && e >= z) || (e <= z && c >= z)) { const y = Math.abs(e - c) < 1e-9 ? [d, f] : [d + (f - d) * (z - c) / (e - c)]; for (const q of y) { a = Math.min(a, q); b = Math.max(b, q); } } } return [a, b]; };
  for (const lay of [0, 1]) for (let i = 0; i <= nu; i++) { const z = lerp(z0, z1, 0.5 - 0.5 * Math.cos(clamp(i / nu, 0.0006, 0.9994) * PI)), [a, b] = span(z); for (let j = 0; j <= nv; j++) { const t = j / nv, y = lerp(a, b, t), e = Math.min(t, 1 - t) * (b - a), ez = Math.min(z - z0, z1 - z), roll = 0.006 * (1 - clamp(Math.min(e, ez) / 0.012)) ** 2; P.push(side * (x(z, y) - roll - lay * th), y, z); } }
  const w = nv + 1, O = (nu + 1) * w, tri = (a: number, b: number, c: number) => (side > 0 ? I.push(a, b, c) : I.push(a, c, b)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j; tri(a, a + 1, a + w); tri(a + 1, a + w + 1, a + w); tri(O + a, O + a + w, O + a + 1); tri(O + a + 1, O + a + w, O + a + w + 1); }
  const rim = (a: number, b: number) => { tri(a, a + O, b); tri(b, a + O, b + O); }; for (let i = 0; i < nu; i++) { rim(i * w, (i + 1) * w); rim((i + 1) * w + nv, i * w + nv); } for (let j = 0; j < nv; j++) { rim(j + 1, j); rim(nu * w + j, nu * w + j + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const u: number[] = [], ys = p.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys); for (let i = 0; i < P.length; i += 3) u.push(side > 0 ? (z1 - P[i + 2]) / (z1 - z0) : (P[i + 2] - z0) / (z1 - z0), (P[i + 1] - y0) / (y1 - y0)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(I); g.computeVertexNormals();
  // a flat triangle fan would face inwards if the outline ran the other way; check once and flip
  const N = g.attributes.normal, k = Math.floor(nu / 2) * w + Math.floor(nv / 2); if (N.getX(k) * side < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.setIndex(I); g.computeVertexNormals(); } return g;
}
/** Re-aim a panel drawn in the side view so that it faces forward: z becomes sideways, depth becomes forward. */
export const faceForward = (g: THREE.BufferGeometry, sx: number, z: number) => { const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getZ(i) * sx, p.getY(i), z + Math.abs(p.getX(i))); const ix = g.index!.array; if (sx > 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); return g; };
