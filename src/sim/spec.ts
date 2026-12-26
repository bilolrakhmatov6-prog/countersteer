import { bikeById, isDirt, type Bike, type Category, starterOf, type Starter } from '../data/bikes';
import { elecOf, partOf, SLOTS, slotsFor, type Build, type Elec, type Fx } from '../data/parts';
import { clamp, lerp } from '../core/math';
import type { TireId } from './surfaces';

/** Everything the physics needs, derived from a motorcycle + its build. */
export interface Spec {
  bike: Bike; kg: number; riderKg: number; mass: number; wb: number; cgH: number; cgZ: number; rake: number;
  rF: number; rR: number; tireW: number; iWheelF: number; iWheelR: number; unsprF: number; unsprR: number;
  travF: number; travR: number; kF: number; kR: number; cF: number; cR: number; reb: number; sagF: number; sagR: number;
  ixx: number; iyy: number; izz: number;
  hp: number; tq: number; hpRpm: number; tqRpm: number; redline: number; idle: number; iEng: number; engBrake: number; twoStroke: boolean; ev: boolean; boost: 'none' | 'super' | 'turbo';
  ratios: number[]; gears: number; bodyMass: number; shiftTime: number; clutchCap: number; heat: number; brakeF: number; brakeR: number; bias: number;
  tire: TireId; cda: number; maxLean: number; leanRate: number; steerMax: number; stability: number; loud: number; topKmh: number;
  /** Brake hydraulics: response rate (1/s), disc heat capacity (J/K), fade onset (C), cold bite, lever free play. */
  line: number; bheatF: number; bheatR: number; fade: number; cold: number; free: number; elec: Elec; quick: boolean; handbrake: string;
  starter: Starter; kt: number; /** Tyre pressures: relative to recommended, and the recommended values in bar. */ tpF: number; tpR: number; barF: number; barR: number; quad: Bike['quad'] | null; cvt: boolean; cvtLow: number;
}
interface Geo { cg: number; cz: number; rake: number; rF: number; rR: number; w: number; tF: number; tR: number; cda: number; lean: number; rate: number; steer: number; brake: number; spread: number; tire: TireId; sag: number; }
const G = {
  sport: { cg: .65, cz: 0, rake: 24.5, rF: .3, rR: .315, w: .16, tF: .12, tR: .125, cda: .36, lean: 52, rate: 1, steer: 30, brake: 1.05, spread: 2.55, tire: 'street', sag: .3 },
  supersport: { cg: .66, cz: .02, rake: 23.5, rF: .3, rR: .32, w: .18, tF: .12, tR: .12, cda: .32, lean: 56, rate: 1.1, steer: 27, brake: 1.15, spread: 2.35, tire: 'street', sag: .28 },
  superbike: { cg: .67, cz: .03, rake: 23.8, rF: .3, rR: .325, w: .2, tF: .12, tR: .12, cda: .31, lean: 57, rate: 1.1, steer: 27, brake: 1.2, spread: 2.05, tire: 'street', sag: .28 },
  naked: { cg: .67, cz: 0, rake: 24.5, rF: .3, rR: .318, w: .18, tF: .13, tR: .13, cda: .43, lean: 52, rate: 1.05, steer: 33, brake: 1.08, spread: 2.5, tire: 'street', sag: .3 },
  adventure: { cg: .68, cz: -.02, rake: 26.5, rF: .34, rR: .33, w: .15, tF: .22, tR: .215, cda: .52, lean: 46, rate: .85, steer: 40, brake: 1, spread: 2.9, tire: 'dual', sag: .32 },
  touring: { cg: .57, cz: -.03, rake: 27.5, rF: .31, rR: .325, w: .19, tF: .125, tR: .125, cda: .55, lean: 44, rate: .72, steer: 36, brake: 1, spread: 2.7, tire: 'street', sag: .32 },
  cruiser: { cg: .5, cz: -.07, rake: 30, rF: .32, rR: .33, w: .2, tF: .13, tR: .1, cda: .52, lean: 36, rate: .72, steer: 36, brake: .85, spread: 2.7, tire: 'street', sag: .32 },
  classic: { cg: .61, cz: -.02, rake: 27, rF: .325, rR: .325, w: .13, tF: .125, tR: .1, cda: .47, lean: 43, rate: .88, steer: 38, brake: .72, spread: 2.4, tire: 'street', sag: .32 },
  modern: { cg: .65, cz: -.01, rake: 25, rF: .3, rR: .318, w: .18, tF: .13, tR: .13, cda: .45, lean: 49, rate: 1, steer: 35, brake: 1.05, spread: 2.5, tire: 'street', sag: .3 },
  custom: { cg: .55, cz: -.05, rake: 28, rF: .33, rR: .325, w: .16, tF: .12, tR: .1, cda: .5, lean: 42, rate: .85, steer: 36, brake: .85, spread: 2.5, tire: 'street', sag: .3 },
  trail: { cg: .7, cz: -.02, rake: 27.5, rF: .345, rR: .325, w: .12, tF: .26, tR: .26, cda: .48, lean: 47, rate: 1.05, steer: 43, brake: .92, spread: 3.2, tire: 'dual', sag: .33 },
  mx: { cg: .73, cz: -.03, rake: 27, rF: .35, rR: .335, w: .11, tF: .31, tR: .31, cda: .46, lean: 50, rate: 1.25, steer: 43, brake: 1, spread: 2.3, tire: 'mxhard', sag: .33 },
  enduro: { cg: .72, cz: -.03, rake: 27, rF: .35, rR: .33, w: .12, tF: .3, tR: .31, cda: .47, lean: 49, rate: 1.2, steer: 45, brake: .98, spread: 3.3, tire: 'enduro', sag: .34 },
  supermoto: { cg: .72, cz: 0, rake: 26, rF: .3, rR: .31, w: .15, tF: .26, tR: .26, cda: .43, lean: 54, rate: 1.3, steer: 43, brake: 1.12, spread: 2.5, tire: 'street', sag: .3 },
  pit: { cg: .62, cz: -.02, rake: 25, rF: .24, rR: .215, w: .075, tF: .17, tR: .16, cda: .42, lean: 47, rate: 1.35, steer: 45, brake: .9, spread: 2.6, tire: 'mxhard', sag: .34 },
} as Record<Category, Geo>;
const QG: Geo = { cg: .56, cz: -.05, rake: 7, rF: .27, rR: .25, w: .24, tF: .25, tR: .25, cda: .56, lean: 30, rate: 1, steer: 36, brake: .95, spread: 2.9, tire: 'mxhard', sag: .32 };
Object.assign(G, { sportquad: QG, racequad: { ...QG, cg: .53, tF: .27, tR: .28, brake: 1.05, spread: 2.5, sag: .33 }, trailquad: { ...QG, cg: .62, tF: .26, tR: .27, tire: 'enduro', cda: .62, steer: 34 }, utility: { ...QG, cg: .62, cz: -.02, tF: .19, tR: .21, tire: 'enduro', cda: .7, steer: 36, brake: .85 }, youthquad: { ...QG, cg: .46, tF: .13, tR: .13, spread: 2.4, brake: .8 } });
const D = Math.PI / 180;

export function resolveSpec(build: Build): Spec {
  const b = bikeById(build.bike), q = b.quad ?? null, g = q ? { ...G[b.cat], rF: q.rF, rR: q.rR, w: q.w } : G[b.cat], t: Build['tune'] = Object.assign({ brakeBias: 0.65, pressF: 1, pressR: 1, reach: 0, tireF: 1, tireR: 1 }, build.tune), youth = b.cat === 'youthquad';
  const fx: Required<Fx> = { hp: 1, tq: 1, redline: 1, kg: 0, brake: 1, heat: 1, shift: 1, clutch: 1, inertia: 1, damping: 1, travel: 1, drag: 1, lean: 1, steer: 1, loud: 1, top: 1, stability: 1, line: 1, bheat: 1, fade: 1, cold: 1, brakeR: 1, free: 1 };
  for (const s of slotsFor(b)) { const f = partOf(build, s.id).fx; if (f) for (const k in f) { const key = k as keyof Fx; if (key === 'kg') fx.kg += f.kg!; else fx[key] *= f[key]!; } }
  const ev = b.layout === 'ev', twoStroke = b.layout === 'single2t', riderKg = youth ? 45 : 80, kg = b.kg + fx.kg, mass = kg + riderKg, dirt = isDirt(b.cat);
  const travF = g.tF * fx.travel, travR = g.tR * fx.travel;
  const long = build.bike.includes('longfork'), rake = (long ? 38 : g.rake) * D;
  const cgH = g.cg + t.height, cgZ = g.cz + (long ? -.12 : 0);
  // springs sized for static sag, so every bike sits correctly at its own weight
  const loadF = mass * 9.81 * (0.5 + cgZ / b.wb), loadR = mass * 9.81 - loadF;
  const sagF = travF * g.sag / t.stiffF, sagR = travR * g.sag / t.stiffR;
  const kF = loadF / (travF * g.sag) * t.stiffF, kR = loadR / (travR * g.sag) * t.stiffR; // whole axle; four-wheelers split it across the two sides
  const zeta = (dirt ? 0.42 : 0.36) * fx.damping * t.damp;
  const cvt = !!q?.cvt, spread = ev ? 1 : g.spread, n = b.gears, redline = b.redline * fx.redline;
  const wTop = b.top * fx.top / 3.6 / g.rR, eTop = redline * 0.985 * Math.PI / 30, topRatio = eTop / wTop * t.gearing;
  const ratios = Array.from({ length: n }, (_, i) => n === 1 ? topRatio : topRatio * Math.pow(spread, Math.pow((n - 1 - i) / (n - 1), 1.18)));
  const tireSel = partOf(build, 'tires').id;
  const boost = partOf(build, 'boost').id;
  const tq = b.tq * fx.tq, iEng = (ev ? 0.012 : 0.004 + b.cc * 0.000018 + (b.layout === 'vtwin45' ? 0.03 : 0)) * fx.inertia;
  return {
    bike: b, starter: starterOf(b), kg, riderKg, mass, wb: b.wb, cgH, cgZ, rake, rF: g.rF, rR: g.rR, tireW: g.w,
    iWheelF: q ? (youth ? 0.12 : 0.34) : b.cat === 'pit' ? 0.16 : 0.42, iWheelR: q ? (youth ? 0.13 : 0.4) : b.cat === 'pit' ? 0.2 : 0.62, unsprF: q ? (youth ? 5 : 10) : b.cat === 'pit' ? 8 : 14, unsprR: q ? (youth ? 5 : 12) : b.cat === 'pit' ? 10 : 18,
    travF, travR, kF, kR, cF: 2 * zeta * Math.sqrt(kF * mass * 0.5), cR: 2 * zeta * Math.sqrt(kR * mass * 0.5), reb: 1.35 * t.rebound, sagF, sagR,
    ixx: mass * (0.1 + b.wb * b.wb * 0.055), iyy: mass * (0.06 + b.wb * b.wb * 0.045 + (q ? 0.05 : 0)), izz: mass * (q ? 0.13 : 0.075),
    hp: b.hp * fx.hp, tq, hpRpm: Math.min(b.hpRpm * fx.redline, redline * 0.98), tqRpm: b.tqRpm, redline, idle: ev ? 0 : b.layout === 'vtwin45' ? 850 : b.cc < 500 ? 1800 : 1200, iEng, engBrake: ev ? tq * 0.12 : twoStroke ? tq * 0.08 : tq * 0.2, twoStroke, ev, boost: boost === 'turbo' ? 'turbo' : boost === 'super' ? 'super' : 'none',
    ratios, gears: n, bodyMass: mass - (q ? (youth ? 20 : 44) : b.cat === 'pit' ? 18 : 32), shiftTime: (ev ? 0 : 0.16) * fx.shift, clutchCap: tq * 1.9 * fx.clutch, heat: fx.heat,
    brakeF: mass * 9.81 * g.rF * 1.12 * g.brake * fx.brake * t.pressF, brakeR: mass * 9.81 * g.rR * 0.62 * g.brake * fx.brake * fx.brakeR * t.pressR, bias: t.brakeBias,
    line: 20 * fx.line, bheatF: 1150 * fx.bheat * clamp(mass / 280, 0.5, 1.6), bheatR: 620 * fx.bheat * clamp(mass / 280, 0.5, 1.6), fade: 330 * fx.fade, cold: fx.cold, free: clamp(0.12 * fx.free * (1 + 0.6 * t.reach), 0.02, 0.25), elec: elecOf(build, b), quick: partOf(build, 'ecu').id === 'race' || ev, handbrake: partOf(build, 'handbrake').id,
    // carcass stiffness at the recommended pressure (bar): low-pressure knobblies are far softer than road tyres
    kt: q ? 75000 : b.cat === 'pit' ? 95000 : dirt ? 130000 : b.cat === 'adventure' ? 165000 : 185000, tpF: t.tireF, tpR: t.tireR, barF: q ? 0.3 : b.cat === 'pit' ? 1.1 : dirt ? 0.95 : b.cat === 'trail' ? 1.5 : 2.4, barR: q ? 0.28 : b.cat === 'pit' ? 1.1 : dirt ? 0.95 : b.cat === 'trail' ? 1.7 : 2.7, quad: q, cvt, cvtLow: topRatio * 3.6,
    tire: (tireSel === 'stock' ? g.tire : tireSel) as TireId, cda: g.cda * fx.drag, maxLean: g.lean * fx.lean * D, leanRate: g.rate * fx.steer * clamp(1.18 - (kg - 150) / 700, 0.7, 1.25), steerMax: g.steer * D, stability: fx.stability, loud: fx.loud, topKmh: b.top,
  };
}

/** Full-throttle crank torque (Nm) at an engine speed. */
export function torqueAt(s: Spec, rpm: number, boost = 1): number {
  const tHp = s.hp * 7127 / s.hpRpm; // hp -> Nm at the power peak
  const pk = Math.max(s.tq, tHp);
  let t: number;
  if (s.ev) t = rpm < s.tqRpm ? pk : Math.min(pk, s.hp * 7127 / Math.max(rpm, 1));
  else {
    const lowRpm = s.idle, low = pk * (s.twoStroke ? 0.3 : 0.62);
    if (rpm < lowRpm) t = low * clamp(rpm / lowRpm, 0.3, 1);
    else if (rpm < s.tqRpm) { const k = (rpm - lowRpm) / (s.tqRpm - lowRpm); t = lerp(low, pk, s.twoStroke ? k * k * k * (4 - 3 * k) : Math.sin(k * Math.PI / 2)); }
    else if (rpm < s.hpRpm) { const k = (rpm - s.tqRpm) / (s.hpRpm - s.tqRpm); t = lerp(pk, tHp, k * k); }
    else t = tHp * (1 - 0.35 * clamp((rpm - s.hpRpm) / Math.max(400, s.redline - s.hpRpm)));
  }
  if (s.boost === 'turbo') t *= lerp(0.66, 1, boost);
  else if (s.boost === 'super') t *= lerp(0.8, 1.02, clamp(rpm / s.redline));
  return t;
}
export interface Stats { power: number; torque: number; weight: number; top: number; accel: number; grip: number; braking: number; handling: number; offroad: number; }
export function statsOf(build: Build): Stats {
  const s = resolveSpec(build), off = isDirt(s.bike.cat) ? 0.55 : s.bike.cat === 'adventure' ? 0.4 : 0.1;
  const vP = Math.cbrt(s.hp * 745 * 0.9 / (0.5 * 1.2 * s.cda)) * 3.6;
  return { power: s.hp, torque: s.tq, weight: s.kg, top: Math.min(vP, s.redline * Math.PI / 30 / s.ratios[s.ratios.length - 1] * s.rR * 3.6), accel: clamp(s.hp / s.mass / 0.8), grip: clamp({ slick: 1, street: .8, rain: .74, dual: .62, mxhard: .5, mxsoft: .45, enduro: .5, winter: .5 }[s.tire]), braking: clamp(s.brakeF / (s.mass * 9.81 * s.rF) / 1.9), handling: clamp((s.leanRate * (s.maxLean / 0.98)) / 1.45), offroad: clamp(off + s.travF * 0.9 + ({ mxsoft: .2, enduro: .2, mxhard: .17, winter: .1, dual: .08 } as Record<string, number>)[s.tire] || 0.05) };
}
export const buildValue = (b: Build) => SLOTS.reduce((a, s) => a + partOf(b, s.id).price, bikeById(b.bike).price);
