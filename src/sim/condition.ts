import { clamp } from '../core/math';
import type { Motorcycle } from './Motorcycle';
import { isMud, MUD, Surf, SURF } from './surfaces';

/**
 * What the road has done to the machine and to the rider's clothes.
 *
 * Four zones on the bike: 0 front wheel, fork and what the front tyre sprays · 1 rear wheel, swingarm and tail underside ·
 * 2 engine, exhaust and belly · 3 tank, seat and upper bodywork. Four on the rider: 0 boots and shins · 1 back and seat of the
 * pants · 2 thighs, chest and arms facing forward · 3 shoulders and helmet. The models carry matching per-vertex exposure
 * masks, so these few numbers decide how much sticks and the masks decide where.
 */
export interface CondSave { mud: number[]; dust: number[]; wet: number[]; fresh: number; tone: number[]; scr: number[]; panel: number; soot: number; tyre: number[]; rMud: number[]; rDust: number[]; rWet: number[]; }
const N = 4, zeros = () => [0, 0, 0, 0];
/** Colour of what sticks (linear RGB, wet), per surface. */
const TONE: Partial<Record<Surf, [number, number, number]>> = { [Surf.Mud]: [0.105, 0.062, 0.034], [Surf.ThickMud]: [0.085, 0.045, 0.024], [Surf.SandyMud]: [0.2, 0.135, 0.075], [Surf.Bog]: [0.06, 0.044, 0.03], [Surf.Dirt]: [0.15, 0.085, 0.046], [Surf.Sand]: [0.3, 0.215, 0.13], [Surf.Gravel]: [0.17, 0.15, 0.13], [Surf.Grass]: [0.09, 0.075, 0.035] };

export class Condition {
  mud = zeros(); dust = zeros(); wet = zeros(); rMud = zeros(); rDust = zeros(); rWet = zeros();
  /** 1 = the mud on the bike is still wet and dark, 0 = baked dry. */
  fresh = 0; tone = [0.11, 0.066, 0.036];
  /** Scratches: left side, right side, front end, underside. */
  scr = zeros(); panel = 0; soot = 0; tyre = [0, 0];
  private acc = 0;
  /** Advance by dt; integrates in 30 Hz slices. */
  step(m: Motorcycle, dt: number) {
    this.acc += dt; if (this.acc < 1 / 30) return; const h = this.acc; this.acc = 0; const g = m.ground.state, rain = g.rain ?? 0, v = Math.abs(m.speed), stand = m.c.stand ? 1 : 0, { mud, dust, wet, rMud, rDust, rWet } = this;
    const add = (a: number[], i: number, x: number) => { a[i] = clamp(a[i] + x); };
    for (const w of m.wheels) {
      const k = 2 / m.wheels.length, rim = Math.abs(w.w * w.R), spin = Math.abs(w.w * w.R - m.speed), s = w.hit.surf, info = MUD[s], soil = info || ((s === Surf.Dirt || s === Surf.Grass) && g.wet > 0.3), f = w.front;
      // clods leave the tyre once the tread runs fast enough; what the tyre is loaded with decides how much
      const fling = clamp((rim - 1.5) / 9) * k;
      if (w.contact && soil && w.depth < 0.35) {
        const deep = clamp(0.35 + w.hit.sink * 4 + w.depth * 4), stick = (info?.stick ?? 0.4 * g.wet) * deep, q = h * 0.055 * stick * (0.25 * k * clamp(v / 2 + rim / 4) + fling * (1 + clamp(spin / 6)));
        this.tint(TONE[s]!, q * 6); this.fresh = clamp(this.fresh + q * 8);
        if (f) { add(mud, 0, q); add(mud, 2, q * 0.55); add(mud, 3, q * 0.16); add(rMud, 0, q * 0.8); add(rMud, 2, q * (0.25 + 0.2 * stand)); }
        else { add(mud, 1, q); add(mud, 2, q * 0.3); add(mud, 3, q * 0.1); add(rMud, 1, q * 0.5); add(rMud, 0, q * 0.4); add(rMud, 3, q * 0.06); }
      } else if (w.contact && SURF[s].dust > 0 && g.wet < 0.3 && g.snow < 0.2) {
        const q = h * 0.006 * SURF[s].dust * (1 - g.wet * 3) * (clamp(v / 9) + clamp(spin / 6) * 0.7) * k; this.tint(TONE[s] ?? TONE[Surf.Dirt]!, q * 2);
        for (let i = 0; i < N; i++) { add(dust, i, q * [1, 1.2, 0.9, 0.55][i]); add(rDust, i, q * [1, 0.7, 0.5, 0.4][i]); }
      }
      // standing water: sprays up the bike and over the legs, and rinses what it touches
      if (w.depth > 0.006 && v > 0.6) { const q = h * clamp(w.depth * 7 + 0.1) * clamp(v / 6) * k; add(wet, f ? 0 : 1, q * 3); add(wet, 2, q * 1.8); add(wet, 3, q * 0.35); add(rWet, 0, q * 2.2); add(rWet, f ? 2 : 1, q * 0.7); const clean = isMud(s) ? 0 : clamp(w.depth * 4) * h * 0.25 * k; add(mud, f ? 0 : 1, -clean); add(dust, f ? 0 : 1, -clean * 2); add(rMud, 0, -clean * 0.6); }
      else if (w.wet > 0.3 && !soil && v > 5) { const q = h * 0.05 * w.wet * clamp(v / 18) * k; add(wet, f ? 0 : 1, q); add(wet, 2, q * 0.5); add(rWet, f ? 0 : 1, q * 0.8); if (SURF[s].paved) { add(dust, f ? 0 : 1, q * 0.03); add(rDust, 1, q * 0.03); } }
      if (w.depth > 0.35) { for (let i = 0; i < 3; i++) { add(wet, i, h * 2); add(mud, i, -h * 0.12); add(dust, i, -h * 0.5); } add(rWet, 0, h * 2); add(rWet, 2, h * 0.5); add(rMud, 0, -h * 0.12); }
      // tread wear follows the energy spent sliding
      const i = f ? 0 : 1; this.tyre[i] = clamp(this.tyre[i] + h * k * w.load * Math.abs(w.slipX * v + (w.slipX > 0.2 ? spin * 0.5 : 0)) * (SURF[s].paved ? 2.2e-8 : 0.5e-8)); w.wear = this.tyre[i];
    }
    // rain falls on everything facing up and forward; moving adds the drops you ride into
    if (rain > 0.03) { const q = h * rain * 0.045; for (let i = 0; i < N; i++) { add(wet, i, q * (0.8 + 0.04 * v)); add(rWet, i, q * [0.45 + 0.03 * v, 0.45, 0.6 + 0.045 * v, 1.25][i]); add(mud, i, -h * rain * 0.0035 * (1 - mud[i] * 0.5)); add(dust, i, -h * rain * 0.03); add(rDust, i, -h * rain * 0.02); add(rMud, i, -h * rain * 0.0015); } }
    // drying: wind, warmth and engine heat for metal; cloth holds on to water much longer
    const air = 1 + v * 0.07, warm = clamp(0.45 + g.temp / 40, 0.2, 1.3), dry = rain > 0.03 ? 0 : 1, hot = 1 + clamp((m.engineTemp - 50) / 40) * 2.2;
    for (let i = 0; i < N; i++) { add(wet, i, -h * 0.016 * air * warm * (i === 2 ? hot : 1) * dry); add(rWet, i, -h * 0.0058 * air * warm * dry); if (mud[i] > 0.05) add(mud, i, -h * 0.0006 * clamp(v / 12) * (MUD[m.rear.hit.surf]?.shed ?? 1)); }
    const damp1 = Math.max(rain > 0.05 ? 1 : 0, (wet[0] + wet[1] + wet[2]) / 3); this.fresh = clamp(this.fresh + h * (damp1 > 0.4 ? 0.2 : -0.011 * air * warm));
    this.soot = clamp(this.soot + h * m.thr * (m.spec.twoStroke ? 0.0004 : 0.00012) * (m.running ? 1 : 0));
    m.mud = clamp(mud[0] * 0.3 + mud[1] * 0.3 + mud[2] * 0.25 + mud[3] * 0.25); m.wet = Math.max(...wet);
  }
  private tint(c: number[], k: number) { k = clamp(k, 0, 1); for (let i = 0; i < 3; i++) this.tone[i] += (c[i] - this.tone[i]) * k; }
  /** A fall: `side` −1 left … +1 right, 0 = over the front; speed in m/s. */
  hit(side: number, speed: number, front = false) {
    const q = clamp(0.08 + speed * 0.022, 0, 0.5), a = Math.abs(side); if (a > 0.2) this.scr[side < 0 ? 0 : 1] = clamp(this.scr[side < 0 ? 0 : 1] + q); else { this.scr[0] = clamp(this.scr[0] + q * 0.4); this.scr[1] = clamp(this.scr[1] + q * 0.4); } if (front) this.scr[2] = clamp(this.scr[2] + q); if (speed > 9) this.panel = clamp(this.panel + (speed - 9) * 0.025); this.rDust[side < 0 ? 2 : 1] = clamp(this.rDust[side < 0 ? 2 : 1] + 0.12);
  }
  /** Rocks and logs that reach the frame rails. */
  belly(q: number) { this.scr[3] = clamp(this.scr[3] + q); }
  /** Pressure washer: k = share of the job done this frame. Leaves the bike wet; it then has to dry. */
  wash(k: number, zone = -1) { for (let i = 0; i < N; i++) if (zone < 0 || zone === i) { this.mud[i] = Math.max(0, this.mud[i] - k); this.dust[i] = Math.max(0, this.dust[i] - k * 2); this.wet[i] = clamp(this.wet[i] + k * 3); } this.soot = Math.max(0, this.soot - k * 0.5); this.fresh = 1; }
  /** Standing in the garage: everything dries, cloth slowest. */
  rest(dt: number) { for (let i = 0; i < N; i++) { this.wet[i] = Math.max(0, this.wet[i] - dt * 0.012); this.rWet[i] = Math.max(0, this.rWet[i] - dt * 0.005); } this.fresh = Math.max(0, this.fresh - dt * 0.01); }
  launder() { this.rMud = zeros(); this.rDust = zeros(); this.rWet = zeros(); }
  repair() { this.scr = zeros(); this.panel = 0; this.soot = 0; } newTyres() { this.tyre = [0, 0]; }
  /** Engine cooling lost to caked radiators and fins. */
  get clog() { return clamp(this.mud[0] * 0.5 + this.mud[2] * 0.6); }
  get dirt() { return clamp(Math.max(0, ...this.mud, ...this.dust.map((d) => d * 0.6))); }
  save(): CondSave { const r = (a: number[]) => a.map((x) => Math.round(x * 1000) / 1000); return { mud: r(this.mud), dust: r(this.dust), wet: r(this.wet), fresh: r([this.fresh])[0], tone: r(this.tone), scr: r(this.scr), panel: r([this.panel])[0], soot: r([this.soot])[0], tyre: this.tyre.map((x) => Math.round(x * 1e5) / 1e5), rMud: r(this.rMud), rDust: r(this.rDust), rWet: r(this.rWet) }; }
  load(s?: Partial<CondSave> | null) { if (!s) return this; const g = (a: unknown, d: number[]) => (Array.isArray(a) ? d.map((q, i) => (Number.isFinite(a[i]) ? clamp(a[i]) : q)) : d), n = (a: unknown) => (Number.isFinite(a) ? clamp(a as number) : 0); this.mud = g(s.mud, zeros()); this.dust = g(s.dust, zeros()); this.wet = g(s.wet, zeros()); this.rMud = g(s.rMud, zeros()); this.rDust = g(s.rDust, zeros()); this.rWet = g(s.rWet, zeros()); this.scr = g(s.scr, zeros()); this.tyre = g(s.tyre, [0, 0]); this.tone = g(s.tone, this.tone); this.fresh = n(s.fresh); this.panel = n(s.panel); this.soot = n(s.soot); return this; }
  /** For replays and riders over the network, which only carry two numbers. */
  rough(mud: number, wet: number) { for (let i = 0; i < N; i++) { this.mud[i] = clamp(mud * [1.1, 1.15, 0.9, 0.4][i]); this.rMud[i] = clamp(mud * [0.9, 0.55, 0.3, 0.05][i]); this.wet[i] = wet; this.rWet[i] = wet * 0.8; } this.fresh = wet > 0.3 ? 1 : 0.4; }
}
