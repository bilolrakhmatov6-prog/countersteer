/** Surface catalogue and the tyre / weather grip model. */
export enum Surf { Asphalt, Concrete, Dirt, Grass, Mud, Sand, Rock, Gravel, Snow, Ice, Wood, Water, ThickMud, SandyMud, Bog }
export interface SurfInfo { name: string; crr: number; rough: number; freq: number; dust: number; paved: boolean; }
export const SURF: SurfInfo[] = [
  { name: 'Asphalt', crr: 0.012, rough: 0.002, freq: 1.2, dust: 0, paved: true }, { name: 'Concrete', crr: 0.012, rough: 0.003, freq: 0.8, dust: 0, paved: true },
  { name: 'Dirt', crr: 0.028, rough: 0.008, freq: 1.1, dust: 1, paved: false }, { name: 'Grass', crr: 0.045, rough: 0.014, freq: 0.9, dust: 0.25, paved: false },
  { name: 'Mud', crr: 0.07, rough: 0.02, freq: 0.7, dust: 0, paved: false }, { name: 'Sand', crr: 0.085, rough: 0.014, freq: 0.6, dust: 0.9, paved: false },
  { name: 'Rock', crr: 0.03, rough: 0.05, freq: 1.0, dust: 0.15, paved: false }, { name: 'Gravel', crr: 0.035, rough: 0.018, freq: 1.8, dust: 0.8, paved: false },
  { name: 'Snow', crr: 0.06, rough: 0.012, freq: 0.7, dust: 0, paved: false }, { name: 'Ice', crr: 0.012, rough: 0.002, freq: 0.6, dust: 0, paved: false },
  { name: 'Wood', crr: 0.016, rough: 0.008, freq: 3.5, dust: 0, paved: true }, { name: 'Water', crr: 0.05, rough: 0.01, freq: 0.8, dust: 0, paved: false },
  { name: 'Thick mud', crr: 0.085, rough: 0.024, freq: 0.7, dust: 0, paved: false }, { name: 'Sandy mud', crr: 0.075, rough: 0.016, freq: 0.7, dust: 0, paved: false }, { name: 'Waterlogged ground', crr: 0.08, rough: 0.018, freq: 0.8, dust: 0, paved: false },
];
export const isMud = (s: Surf) => s === Surf.Mud || s >= Surf.ThickMud;
/** How each mud behaves: stick = how fast it builds up on the bike, thick = how much a clod weighs, shed = how easily it flies off, drag = suction on the wheels. */
export const MUD: Partial<Record<Surf, { stick: number; thick: number; shed: number; drag: number }>> = {
  [Surf.Mud]: { stick: 1, thick: 0.6, shed: 1, drag: 1 }, [Surf.ThickMud]: { stick: 1.6, thick: 1, shed: 0.45, drag: 1.35 }, [Surf.SandyMud]: { stick: 0.7, thick: 0.5, shed: 1.7, drag: 0.8 }, [Surf.Bog]: { stick: 0.8, thick: 0.3, shed: 1.4, drag: 1.05 },
};
export type TireId = 'street' | 'slick' | 'rain' | 'dual' | 'mxsoft' | 'mxhard' | 'enduro' | 'winter';
//                         asph conc dirt grass mud  sand rock grvl snow ice  wood water thck sndy bog
const GRIP: Record<TireId, number[]> = {
  street: [1.12, 1.08, 0.58, 0.45, 0.24, 0.34, 0.66, 0.52, 0.22, 0.1, 0.8, 0.5, 0.18, 0.27, 0.2],
  slick: [1.42, 1.34, 0.5, 0.35, 0.18, 0.28, 0.7, 0.45, 0.14, 0.07, 0.85, 0.3, 0.13, 0.2, 0.13],
  rain: [1.05, 1.02, 0.6, 0.5, 0.28, 0.36, 0.64, 0.54, 0.26, 0.12, 0.8, 0.72, 0.22, 0.31, 0.25],
  dual: [0.98, 0.95, 0.76, 0.66, 0.44, 0.5, 0.74, 0.7, 0.34, 0.12, 0.8, 0.55, 0.36, 0.46, 0.37],
  mxsoft: [0.8, 0.78, 0.94, 0.88, 0.84, 0.86, 0.68, 0.78, 0.56, 0.13, 0.7, 0.6, 0.78, 0.86, 0.7],
  mxhard: [0.86, 0.84, 1.0, 0.82, 0.62, 0.7, 0.76, 0.84, 0.46, 0.12, 0.76, 0.56, 0.52, 0.68, 0.5],
  enduro: [0.84, 0.82, 0.92, 0.84, 0.74, 0.76, 0.92, 0.82, 0.56, 0.16, 0.86, 0.62, 0.68, 0.76, 0.64],
  winter: [0.82, 0.8, 0.84, 0.76, 0.56, 0.6, 0.72, 0.76, 0.74, 0.62, 0.72, 0.58, 0.5, 0.58, 0.48],
};
/** Fraction of dry grip kept on a soaked paved surface. */
const WET: Record<TireId, number> = { street: 0.74, slick: 0.38, rain: 0.93, dual: 0.76, mxsoft: 0.66, mxhard: 0.64, enduro: 0.72, winter: 0.74 };
/** How well the tread digs: extra drive from throwing soft material backwards. */
export const DIG: Record<TireId, number> = { street: 0.04, slick: 0, rain: 0.06, dual: 0.14, mxsoft: 0.34, mxhard: 0.22, enduro: 0.28, winter: 0.24 };
export interface GroundState { wet: number; snow: number; temp: number; /** How full the rain puddles are, 0..1. */ pool?: number; /** Rainfall right now, 0..1. */ rain?: number; }
/** Tyre pressure relative to the recommended value. Low pressure spreads the load on loose ground; on tarmac either way costs grip. */
export const pressureGrip = (p: number, s: Surf) => (SURF[s].paved ? 1 - 0.3 * (p - 1) ** 2 : 1 + (s === Surf.Rock || s === Surf.Sand || s === Surf.Snow ? 0.17 : 0.11) * (1 - p));
export function gripOf(tire: TireId, s: Surf, g: GroundState): number {
  const base = GRIP[tire][s], info = SURF[s];
  let mu = base * (info.paved ? 1 - g.wet * (1 - WET[tire]) : s === Surf.Snow || s === Surf.Ice || s === Surf.Water ? 1 : 1 - g.wet * (s === Surf.Rock ? 0.38 : s === Surf.Sand ? -0.12 : s === Surf.Gravel ? 0.12 : 0.26));
  if (g.snow > 0.02 && s !== Surf.Water) mu = mu * (1 - g.snow) + GRIP[tire][Surf.Snow] * g.snow;
  if (info.paved && g.temp < 8 && tire !== 'winter') mu *= 1 - (8 - g.temp) * 0.008;
  return mu;
}
