import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export type V3 = [number, number, number];
export const v = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

/** Loft section: z, centre y, half width, height above centre, depth below centre, superellipse power. */
export type Sec = [number, number, number, number, number, number?];
export function loft(secs: Sec[], nu = 28, nv = 22, x0 = 0): THREE.BufferGeometry {
  const S = secs.map((s) => [s[0], s[1], s[2], s[3], s[4], s[5] ?? 2.4]), P: number[] = [], I: number[] = [], m = S.length - 1;
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i <= nu; i++) { const u = i / nu * m, k = Math.min(m - 1, Math.floor(u)), t = u - k, a = S[Math.max(0, k - 1)], b = S[k], c = S[k + 1], d = S[Math.min(m, k + 2)], q = b.map((_, j) => cr(a[j], b[j], c[j], d[j], t));
    for (let j = 0; j < nv; j++) { const th = j / nv * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), e = 2 / Math.max(1.2, q[5]); P.push(x0 + Math.sign(cs) * Math.pow(Math.abs(cs), e) * Math.max(0.0005, q[2]), q[1] + Math.sign(sn) * Math.pow(Math.abs(sn), e) * Math.max(0.0005, sn > 0 ? q[3] : q[4]), q[0]); } }
  const flip = S[m][0] > S[0][0]; const tri = (a: number, b: number, c: number) => (flip ? I.push(a, b, c) : I.push(a, c, b));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * nv + j, b = i * nv + (j + 1) % nv; tri(a, b, a + nv); tri(b, b + nv, a + nv); }
  for (const e of [0, 1]) { const r = e ? nu * nv : 0, c = P.length / 3; let x = 0, y = 0, z = 0; for (let j = 0; j < nv; j++) { x += P[(r + j) * 3]; y += P[(r + j) * 3 + 1]; z += P[(r + j) * 3 + 2]; } P.push(x / nv, y / nv, z / nv); for (let j = 0; j < nv; j++) e ? tri(r + j, r + (j + 1) % nv, c) : tri(r + (j + 1) % nv, r + j, c); }
  return finish(P, I);
}
function finish(P: number[], I: number[], uv?: number[]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv ?? new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return g; }
/** Curved shell between two edge curves; bulge pushes the middle outward along x. */
export function patch(top: V3[], bot: V3[], bulge = 0.02, thick = 0.006, nu = 14, nv = 8): THREE.BufferGeometry {
  const A = new THREE.CatmullRomCurve3(top.map(v), false, 'centripetal'), B = new THREE.CatmullRomCurve3(bot.map(v), false, 'centripetal'), P: number[] = [], I: number[] = [], sg = Math.sign(top.reduce((s, p) => s + p[0], 0) + bot.reduce((s, p) => s + p[0], 0)) || 1;
  for (const side of [0, 1]) for (let i = 0; i <= nu; i++) { const a = A.getPoint(i / nu), b = B.getPoint(i / nu); for (let j = 0; j <= nv; j++) { const t = j / nv, p = a.clone().lerp(b, t); p.x += sg * (Math.sin(t * Math.PI) * bulge * (0.6 + 0.4 * Math.sin(i / nu * Math.PI)) - side * thick); P.push(p.x, p.y, p.z); } }
  const W = nv + 1, O = (nu + 1) * W, probe = (a: number, b: number, c: number) => { const va = new THREE.Vector3().fromArray(P, a * 3), vb = new THREE.Vector3().fromArray(P, b * 3), vc = new THREE.Vector3().fromArray(P, c * 3); return vb.sub(va).cross(vc.sub(va)).x; }; const mid = Math.floor(nu / 2) * W + Math.floor(nv / 2), fl = probe(mid, mid + 1, mid + W) * sg < 0; const tri = (a: number, b: number, c: number, f: boolean) => (f ? I.push(a, c, b) : I.push(a, b, c));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * W + j; tri(a, a + 1, a + W, fl); tri(a + 1, a + W + 1, a + W, fl); tri(O + a, O + a + 1, O + a + W, !fl); tri(O + a + 1, O + a + W + 1, O + a + W, !fl); }
  const g1 = finish(P, I), rim: number[] = [], ri: number[] = [], ring: number[] = []; for (let i = 0; i <= nu; i++) ring.push(i * W); for (let j = 1; j <= nv; j++) ring.push(nu * W + j); for (let i = nu - 1; i >= 0; i--) ring.push(i * W + nv); for (let j = nv - 1; j > 0; j--) ring.push(j);
  ring.forEach((r) => { rim.push(P[r * 3], P[r * 3 + 1], P[r * 3 + 2], P[(r + O) * 3], P[(r + O) * 3 + 1], P[(r + O) * 3 + 2]); }); const n = ring.length; for (let i = 0; i < n; i++) { const a = i * 2, b = (i + 1) % n * 2; ri.push(a, b, a + 1, b, b + 1, a + 1, a, a + 1, b, b, a + 1, b + 1); }
  return mergeGeometries([g1, finish(rim, ri)])!;
}
export function tube(pts: V3[], r: number | ((t: number) => number), seg = 24, rad = 10, closed = false): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map(v), closed, 'centripetal'); if (typeof r === 'number') return new THREE.TubeGeometry(c, seg, r, rad, closed); const g = new THREE.TubeGeometry(c, seg, 1, rad, closed), P = g.attributes.position as THREE.BufferAttribute, p = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), k = r(i / seg); for (let j = 0; j <= rad; j++) { const q = i * (rad + 1) + j; p.fromBufferAttribute(P, q).sub(o).multiplyScalar(k).add(o); P.setXYZ(q, p.x, p.y, p.z); } } g.computeVertexNormals(); return g;
}
export function rod(a: V3, b: V3, r0: number, r1 = r0, n = 14): THREE.BufferGeometry { const A = v(a), B = v(b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(r1, r0, L, n, 1); g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, B.sub(A).normalize())); g.translate(...a); return g; }
export function box(x: number, y: number, z: number, w: number, h: number, d: number, r = 0.008, rx = 0, ry = 0, rz = 0) { const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)); if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); return g.translate(x, y, z); }
/** Disc / cylinder whose axis is X. */
export function disc(x: number, y: number, z: number, r: number, w: number, n = 28, r2 = r) { return new THREE.CylinderGeometry(r2, r, w, n).rotateZ(-Math.PI / 2).translate(x, y, z); }
export function lathe(pts: [number, number][], n = 40): THREE.BufferGeometry { return new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n).rotateZ(-Math.PI / 2); }
export function ball(x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, n = 18) { return new THREE.SphereGeometry(r, n, Math.round(n * 0.7)).scale(sx, sy, sz).translate(x, y, z); }
export function extrude(pts: [number, number][], w: number, x: number, bevel = 0.004, holes: [number, number, number][] = []) { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(-p[0], p[1]))); for (const [z, y, r] of holes) { const h = new THREE.Path(); h.absarc(-z, y, r, 0, Math.PI * 2, true); s.holes.push(h); } const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 }); return g.rotateY(Math.PI / 2).translate(x - w / 2 + bevel, 0, 0); }
export const mirror = (g: THREE.BufferGeometry) => { const m = g.clone().scale(-1, 1, 1); const ix = m.index; if (ix) { const a = ix.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } } else { for (const k of Object.keys(m.attributes)) { const at = m.attributes[k] as THREE.BufferAttribute, s = at.itemSize, a = at.array; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < s; c++) { const t = a[i * s + c]; a[i * s + c] = a[(i + 2) * s + c]; a[(i + 2) * s + c] = t; } } } return m; };
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry { const l = list.map((g) => { let q = g; if (!q.index) { const n = q.attributes.position.count, a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; q = q.clone(); q.setIndex(new THREE.BufferAttribute(a, 1)); } for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') q.deleteAttribute(k); if (!q.attributes.uv) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); q.clearGroups(); return q; }); return mergeGeometries(l, false)!; }
export { X as AXIS_X };
/** Collects geometry by material so an assembly ends up as a handful of draw calls. */
export class Bag {
  m = new Map<string, THREE.BufferGeometry[]>();
  add(mat: string, ...g: THREE.BufferGeometry[]) { let a = this.m.get(mat); if (!a) this.m.set(mat, (a = [])); a.push(...g); return this; }
  both(mat: string, ...g: THREE.BufferGeometry[]) { for (const q of g) this.add(mat, q, mirror(q)); return this; }
  build(mats: Record<string, THREE.Material>, group: THREE.Object3D, off: V3 = [0, 0, 0], uv?: (g: THREE.BufferGeometry, mat: string) => void, shadow = true) { for (const [k, l] of this.m) { const g = merge(l); uv?.(g, k); g.translate(-off[0], -off[1], -off[2]); const me = new THREE.Mesh(g, mats[k]); me.name = k; me.castShadow = shadow && k !== 'glass'; me.receiveShadow = true; group.add(me); } return group; }
}
