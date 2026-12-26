import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Course, World } from '../world/World';
import { Path } from '../core/math';
import type { CustomCourse } from './save';
/** Follows one rider through the checkpoints of a course. */
export class Tracker {
  gate = 0; lap = 0; laps: number[] = []; lapT = 0; time = 0; splits: number[] = []; finished = false; private px = NaN; private pz = NaN; wrong = 0; last = 0; estimate = 0;
  constructor(public c: Course, public total: number) {}
  get passed() { return this.lap * this.c.gates.length + this.gate; }
  /** Sort key: gates passed plus how close we are to the next one. */
  key(x: number, z: number) { if (this.finished) return 1e9 - this.time; const g = this.c.gates[this.gate], p = this.c.gates[(this.gate + this.c.gates.length - 1) % this.c.gates.length], L = Math.hypot(g.x - p.x, g.z - p.z) || 1; return this.passed + clamp(1 - Math.hypot(g.x - x, g.z - z) / (L * 1.5), 0, 0.999); }
  /** Returns 'gate', 'lap' or 'finish' on the frame a checkpoint is crossed. */
  update(dt: number, x: number, z: number, fx: number, fz: number, v: number): '' | 'gate' | 'lap' | 'finish' {
    if (this.finished) return ''; this.time += dt; this.lapT += dt; const g = this.c.gates[this.gate], s = Math.sin(g.yaw), k = Math.cos(g.yaw), a1 = (x - g.x) * s + (z - g.z) * k, a0 = (this.px - g.x) * s + (this.pz - g.z) * k, lat = Math.abs((x - g.x) * k - (z - g.z) * s); this.px = x; this.pz = z; const dx = g.x - x, dz = g.z - z, d = Math.hypot(dx, dz) || 1; const ok = this.c.user ? d < 7 : (a0 < 0 && a1 >= 0 && lat < g.w / 2 + 3.5) || d < 1.5; if (!ok) { const nx = this.c.user ? { i: 0, tx: dx / d, tz: dz / d } : null; if (!nx) { const q = this.c.path.nearest(x, z), t = this.c.path.tan[q.i]; this.wrong = v > 3 && q.d < 25 && fx * t.x + fz * t.z < -0.5 ? this.wrong + dt : 0; } return ''; }
    this.wrong = 0; this.splits.push(this.time); this.gate++; if (this.gate < this.c.gates.length) return 'gate'; this.gate = 0; this.lap++; this.last = this.lapT; this.laps.push(this.lapT); this.lapT = 0; if (this.lap >= this.total) { this.finished = true; return 'finish'; } return 'lap';
  }
  best() { return this.laps.length ? Math.min(...this.laps) : 0; }
}
export function customCourse(w: World, c: CustomCourse): Course {
  const P = c.pts.map(([x, z]) => ({ x, z })), n = P.length; let L = 0; for (let i = 1; i < n; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); if (c.loop) L += Math.hypot(P[0].x - P[n - 1].x, P[0].z - P[n - 1].z); const path = new Path(P, c.loop, Math.max(1, L / 1500)); void w;
  const order = c.loop ? [...P.slice(1), P[0]] : P.slice(1); const gates = order.map((p, i) => { const a = i ? order[i - 1] : P[0]; return { x: p.x, z: p.z, yaw: Math.atan2(p.x - a.x, p.z - a.z), w: 12 }; }); const T = L / 15; return { id: c.id, name: c.name, kind: c.loop ? 'circuit' : 'sprint', type: w.id === 'nyc' ? 'city' : 'enduro', path, width: 8, laps: c.laps, desc: 'Your own course.', gates, speed: new Float32Array(path.pts.length).fill(15), par: [T, T * 1.35, T * 2], user: true };
}
export function gridSlot(c: Course, i: number): { x: number; z: number; yaw: number; s: number } { if (c.user) { const p = c.path.at(0), g = c.gates[0], yaw = Math.atan2(g.x - p.x, g.z - p.z), o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.6; return { x: p.x + Math.cos(yaw) * o, z: p.z - Math.sin(yaw) * o, yaw, s: 0 }; } const cols = Math.max(1, Math.min(c.type === 'mx' || c.type === 'sx' || c.type === 'sand' ? 8 : 3, Math.floor((c.width - 0.6) / (c.type === 'road' || c.type === 'city' ? 2.4 : 1.35)))), row = Math.floor(i / cols), col = i % cols, s = c.kind === 'circuit' ? c.path.length - 5 - row * 4.2 : Math.max(1, 13 - row * 4), p = c.path.at(s), o = (col - (cols - 1) / 2) * ((c.width - 1.2) / cols); return { x: p.x + p.tz * o, z: p.z - p.tx * o, yaw: Math.atan2(p.tx, p.tz), s }; }
/** Checkpoint flags and direction chevrons that move along the course. */
export class Markers {
  group = new THREE.Group(); private flags: THREE.Group[] = []; private arrows: THREE.InstancedMesh; private mats: THREE.MeshStandardMaterial[] = []; private y: (x: number, z: number) => number; private t = 0; private build: THREE.InstancedMesh;
  constructor(world: World) {
    const hit = { h: 0, nx: 0, ny: 1, nz: 0, surf: 0, sink: 0, water: 0, curv: 0 }; this.y = (x, z) => world.query(x, 500, z, hit).h; const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(0, 3.1); shape.quadraticCurveTo(0.45, 3.35, 0.75, 2.6); shape.quadraticCurveTo(0.7, 1.4, 0.12, 0.75); shape.lineTo(0, 0.75); const fg = new THREE.ShapeGeometry(shape, 10), pg = new THREE.CylinderGeometry(0.022, 0.03, 3.3, 7).translate(0, 1.55, 0);
    for (const c of ['#d7261e', '#f4f1ea']) { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.7, emissive: c, emissiveIntensity: 0.35 }); this.mats.push(m); for (const s of [-1, 1]) { const f = new THREE.Group(); f.add(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: '#30343a', roughness: 0.4, metalness: 0.6 })), new THREE.Mesh(fg, m)); f.children.forEach((o) => (o.castShadow = true)); f.userData.s = s; f.scale.x = s; g.add(f); } this.group.add(g); this.flags.push(g); }
    const a = new THREE.Shape(); a.moveTo(-1.1, -0.5); a.lineTo(0, 0.5); a.lineTo(1.1, -0.5); a.lineTo(1.1, 0.05); a.lineTo(0, 1.05); a.lineTo(-1.1, 0.05); const ag = new THREE.ShapeGeometry(a).rotateX(-Math.PI / 2).rotateY(Math.PI); this.arrows = new THREE.InstancedMesh(ag, new THREE.MeshBasicMaterial({ color: '#ff4a3d', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12, side: THREE.DoubleSide }), 14); this.arrows.frustumCulled = false; this.arrows.count = 0; this.group.add(this.arrows);
    this.build = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 5, 8).translate(0, 2.5, 0), new THREE.MeshStandardMaterial({ color: '#d7261e', emissive: '#d7261e', emissiveIntensity: 0.8 }), 64); this.build.count = 0; this.build.frustumCulled = false; this.group.add(this.build); this.hide();
  }
  hide() { this.flags.forEach((f) => (f.visible = false)); this.arrows.count = 0; }
  placed(pts: [number, number][]) { const m = new THREE.Matrix4(); this.build.count = Math.min(64, pts.length); pts.slice(0, 64).forEach(([x, z], i) => this.build.setMatrixAt(i, m.makeTranslation(x, this.y(x, z), z))); this.build.instanceMatrix.needsUpdate = true; }
  update(dt: number, c: Course, t: Tracker, x: number, z: number, guide: boolean) {
    const n = c.gates.length; this.flags.forEach((f, k) => { const i = t.gate + k, last = t.lap >= t.total - 1 && i >= n; f.visible = !t.finished && !last; if (!f.visible) return; const g = c.gates[i % n], w = Math.max(1.6, g.w / 2 + 0.5); f.position.set(g.x, 0, g.z); f.rotation.y = g.yaw; f.children.forEach((p) => { const s = p.userData.s as number, wx = g.x + Math.cos(g.yaw) * s * w, wz = g.z - Math.sin(g.yaw) * s * w; p.position.set(s * w, this.y(wx, wz) - 0.05, 0); p.rotation.y = Math.sin(performance.now() * 0.002 + s) * 0.12; }); });
    this.t -= dt; if (this.t > 0) return; this.t = 0.12; if (!guide || c.user || t.finished) { this.arrows.count = 0; return; } const q = c.path.nearest(x, z), m = new THREE.Matrix4(), sp = 7, s0 = Math.ceil((q.i * c.path.step + 7) / sp) * sp; let k = 0; for (let s = s0; k < 14 && s < s0 + 98; s += sp) { if (c.kind !== 'circuit' && s > c.path.length) break; const p = c.path.at(((s % c.path.length) + c.path.length) % c.path.length), yaw = Math.atan2(p.tx, p.tz), y = this.y(p.x, p.z), p2 = c.path.at(Math.min(c.path.length, ((s + 1.2) % c.path.length))), y2 = this.y(p2.x, p2.z); m.compose(new THREE.Vector3(p.x, y + 0.09, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan2(y2 - y, 1.2), yaw, 0, 'YXZ')), new THREE.Vector3(Math.min(1, c.width / 6), 1, 1)); this.arrows.setMatrixAt(k++, m); } this.arrows.count = k; this.arrows.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.group.removeFromParent(); this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
}
export const fmt = (t: number) => { if (!Number.isFinite(t) || t <= 0) return '–'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
