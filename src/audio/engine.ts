import { clamp, rng } from '../core/math';
import type { Spec } from '../sim/spec';
import type { Layout } from '../data/bikes';
/** Crank angles (out of 720 degrees) at which each cylinder fires. This is what gives every layout its own voice. */
export const FIRING: Record<Layout, number[]> = { single: [0], single2t: [0, 360], twin: [0, 360], twin270: [0, 270], vtwin: [0, 290], vtwin45: [0, 315], ltwin: [0, 270], boxer: [0, 360], triple: [0, 240, 480], inline4: [0, 180, 360, 540], cross4: [0, 270, 450, 540], v4: [0, 90, 290, 380], ev: [] };
const SR = 32000;
export interface EngineTone { key: string; rpms: number[]; on: Float32Array[]; off: Float32Array[]; }
const cache = new Map<string, EngineTone>();
/** Offline synthesis: combustion pulses through an exhaust waveguide, rendered as seamless loops at several engine speeds. */
export function engineTone(s: Spec, nodes = 6): EngineTone {
  const b = s.bike, loud = Math.round(s.loud * 5) / 5, key = [b.layout, Math.round(b.cc / 60), loud, s.boost, nodes, Math.round(s.redline / 800)].join('|'), hit = cache.get(key); if (hit) return hit;
  const lo = Math.max(700, s.idle || 900), hi = s.redline, rpms = Array.from({ length: nodes }, (_, i) => lo * Math.pow(hi / lo, i / (nodes - 1))), fire = FIRING[b.layout], cyl = Math.max(1, fire.length), per = b.cc / cyl, r = rng(Math.round(b.cc + b.hp * 7 + b.year));
  const f0 = b.layout === 'single2t' ? 230 - Math.min(90, b.cc * 0.25) : 62 + 5200 / Math.max(45, per), pipe = b.layout === 'single2t' ? 0.0034 : 0.0042 + per * 0.0000045 + (cyl > 2 ? -0.0009 : 0), bright = clamp(0.2 + (loud - 1) * 0.5 + (cyl > 2 ? 0.1 : 0), 0.12, 0.7);
  const make = (rpm: number, on: boolean) => {
    if (b.layout === 'ev') { const n = SR, o = new Float32Array(n), f = Math.round(rpm / 60 * 8); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = (Math.sin(t * f * 6.2832) * 0.32 + Math.sin(t * f * 2 * 6.2832 + Math.sin(t * f * 6.2832) * 0.6) * 0.14 + Math.sin(t * f * 5 * 6.2832) * 0.06) * (on ? 1 : 0.5); } return o; }
    const cyc = 120 / rpm, nc = Math.max(4, Math.min(28, Math.round(0.75 / cyc))), n = Math.round(nc * cyc * SR), src = new Float32Array(n), amp = on ? 1 : 0.42; const base = fire.map(() => 0.9 + r() * 0.2);
    for (let c = 0; c < nc; c++) fire.forEach((a, k) => { const jit = (r() - 0.5) * 0.006 * cyc * (on ? 1 : 2.4), p0 = ((c + a / 720) * cyc + jit) * SR, A = amp * base[k] * (0.9 + r() * 0.2) * (!on && r() < 0.13 ? 1.7 : 1), dur = Math.min(0.045, cyc * 0.8), m = Math.floor(dur * SR), tau = (b.layout === 'single2t' ? 0.0032 : 0.0055 + per * 0.000006) * (on ? 1 : 0.7); for (let i = 0; i < m; i++) { const t = i / SR, e = Math.exp(-t / tau) * Math.min(1, i / 5), v = (Math.sin(6.2832 * f0 * t * (1 + 0.35 * Math.exp(-t * 260))) + 0.45 * Math.sin(6.2832 * f0 * 2.6 * t) * Math.exp(-t * 300) + (r() - 0.5) * (on ? 0.85 : 0.5) * (0.5 + bright)) * e; src[((Math.floor(p0) + i) % n + n) % n] += v * A; } });
    // exhaust: reflecting pipe with losses, run twice so the loop point is seamless
    const D = Math.max(4, Math.round(pipe * SR)), D2 = Math.round(D * 1.72), buf = new Float32Array(4096); let w = 0, lp = 0, l2 = 0, hp = 0, prev = 0; const fb = b.layout === 'single2t' ? 0.5 : 0.36, kLP = clamp(bright + (on ? 0.12 : -0.06), 0.08, 0.85), out = new Float32Array(n), inR = rpm / 60;
    for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) { const x = src[i], y = x - fb * buf[(w - D + 4096) & 4095] + fb * 0.55 * buf[(w - D2 + 4096) & 4095]; lp += (y - lp) * kLP; buf[w] = lp; w = (w + 1) & 4095; l2 += (lp - l2) * 0.6; hp = 0.994 * (hp + l2 - prev); prev = l2; let v = Math.tanh(hp * (on ? 1.9 : 1.3) * (0.8 + loud * 0.3)); const t = i / SR; v += Math.sin(6.2832 * Math.round(inR * (cyl > 1 ? 7 : 5) * n / SR) / (n / SR) * t) * 0.018 * (on ? 1 : 1.5); if (q) out[i] = v; }
    let pk = 0; for (const v of out) pk = Math.max(pk, Math.abs(v)); const g = (on ? 0.85 : 0.6) / Math.max(pk, 0.01); for (let i = 0; i < n; i++) out[i] *= g; return out;
  };
  const t = { key, rpms, on: rpms.map((x) => make(x, true)), off: rpms.map((x) => make(x, false)) }; cache.set(key, t); if (cache.size > 14) cache.delete(cache.keys().next().value!); return t;
}
export { SR };
/** Live voice: crossfades the rendered loops by engine speed and load. */
export class EngineVoice {
  out: GainNode; private src: { s: AudioBufferSourceNode; g: GainNode; rpm: number; on: boolean }[] = []; private lp: BiquadFilterNode; private whine: OscillatorNode | null = null; private wg: GainNode | null = null; pan: PannerNode | null = null; load = 0; loud: number;
  constructor(private ctx: AudioContext, public s: Spec, dest: AudioNode, spatial: boolean) {
    const t = engineTone(s, spatial ? 4 : 6); this.loud = s.loud; this.out = ctx.createGain(); this.out.gain.value = 0; this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000; this.lp.connect(this.out); if (spatial) { const p = (this.pan = ctx.createPanner()); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 5; p.rolloffFactor = 1.3; this.out.connect(p).connect(dest); } else this.out.connect(dest);
    t.rpms.forEach((rpm, i) => { for (const on of [true, false]) { const d = on ? t.on[i] : t.off[i], b = ctx.createBuffer(1, d.length, SR); b.copyToChannel(d as Float32Array<ArrayBuffer>, 0); const q = ctx.createBufferSource(), g = ctx.createGain(); q.buffer = b; q.loop = true; g.gain.value = 0; q.connect(g).connect(this.lp); q.start(0, Math.random() * b.duration); this.src.push({ s: q, g, rpm, on }); } });
    if (s.boost !== 'none') { this.whine = ctx.createOscillator(); this.whine.type = 'triangle'; this.wg = ctx.createGain(); this.wg.gain.value = 0; this.whine.connect(this.wg).connect(this.out); this.whine.start(); }
  }
  update(dt: number, rpm: number, thr: number, boost: number, vol: number, muffle: number) {
    const n = this.ctx.currentTime, L = (this.load += (clamp(thr * 1.15) - this.load) * Math.min(1, dt * 14)), r = Math.max(this.s.ev ? 60 : 500, rpm), N = this.src.length / 2, x = Math.log(r); for (let i = 0; i < this.src.length; i++) { const e = this.src[i], k = i >> 1, c = Math.log(e.rpm), p = k ? Math.log(this.src[(k - 1) * 2].rpm) : -1e9, q = k < N - 1 ? Math.log(this.src[(k + 1) * 2].rpm) : 1e9, w = x < c ? (k ? clamp((x - p) / (c - p)) : 1) : k < N - 1 ? clamp((q - x) / (q - c)) : 1; e.s.playbackRate.setTargetAtTime(clamp(r / e.rpm, 0.3, 3), n, 0.012); e.g.gain.setTargetAtTime(Math.sin(w * 1.5708) * (e.on ? Math.sin(L * 1.5708) : Math.cos(L * 1.5708)), n, 0.018); }
    const u = clamp(r / this.s.redline); this.lp.frequency.setTargetAtTime((1500 + 7500 * u * (0.35 + 0.65 * L)) * (0.55 + 0.45 * this.loud) * (1 - muffle * 0.6), n, 0.04); this.out.gain.setTargetAtTime(this.s.ev ? vol * 0.35 * clamp(rpm / 900) * (0.35 + L * 0.65) : rpm < 120 ? 0 : vol * (0.24 + 0.46 * L + 0.2 * u) * (0.62 + 0.3 * this.loud), n, 0.03); if (this.whine && this.wg) { this.whine.frequency.setTargetAtTime(this.s.boost === 'super' ? r * 0.36 : 1800 + 6800 * boost, n, 0.05); this.wg.gain.setTargetAtTime(this.s.boost === 'super' ? 0.05 * u : 0.045 * boost * boost, n, 0.08); }
  }
  dispose() { this.src.forEach((e) => { e.s.stop(); e.s.disconnect(); }); this.whine?.stop(); this.out.disconnect(); this.pan?.disconnect(); }
}
