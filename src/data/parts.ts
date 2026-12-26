import { type Bike, type Category, isDirt, isOffroad, isQuad } from './bikes';

/** Multiplicative / additive effects a part has on the simulated motorcycle. */
export interface Fx { hp?: number; tq?: number; redline?: number; kg?: number; brake?: number; heat?: number; shift?: number; clutch?: number; inertia?: number; damping?: number; travel?: number; drag?: number; lean?: number; steer?: number; loud?: number; top?: number; stability?: number;
  /** Brakes: response rate of the hydraulics, heat capacity of the discs, fade temperature, bite when cold, rear-only force, free play in the lever. */
  line?: number; bheat?: number; fade?: number; cold?: number; brakeR?: number; free?: number; }
export interface Part { id: string; name: string; note: string; price: number; fx?: Fx; }
export interface Slot { id: SlotId; name: string; group: 'engine' | 'chassis' | 'brakes' | 'visual' | 'offroad'; parts: Part[]; fits?: (b: Bike) => boolean; }
export type SlotId = 'engine' | 'ecu' | 'boost' | 'intake' | 'filter' | 'exhaust' | 'cooling' | 'clutch' | 'suspension' | 'brakes' | 'discs' | 'calipers' | 'pads' | 'master' | 'lines' | 'levers' | 'handbrake' | 'tires' | 'weight' | 'rims' | 'bars' | 'mirrors' | 'seat' | 'fairing' | 'lights' | 'plate' | 'guards' | 'protection';

const ice = (b: Bike) => b.layout !== 'ev', dirt = (b: Bike) => isDirt(b.cat) || b.cat === 'supermoto';
const p = (id: string, name: string, note: string, price: number, fx?: Fx): Part => ({ id, name, note, price, fx });

export const SLOTS: Slot[] = [
  { id: 'engine', name: 'Engine', group: 'engine', parts: [
    p('stock', 'Stock internals', 'Factory configuration', 0),
    p('head', 'Ported head and cams', 'Top-end power, higher redline', 1800, { hp: 1.07, tq: 1.02, redline: 1.03, heat: 1.05 }),
    p('bigbore', 'Big-bore kit', 'More displacement and torque everywhere', 3200, { hp: 1.1, tq: 1.14, redline: 0.98, kg: 1, heat: 1.12 }),
    p('race', 'Race-built engine', 'Forged pistons, titanium rods and valves', 7800, { hp: 1.2, tq: 1.15, redline: 1.06, kg: -2, heat: 1.18, inertia: 0.85 }) ] },
  { id: 'ecu', name: 'ECU', group: 'engine', parts: [
    p('stock', 'Stock map', 'Emissions-friendly fuelling', 0),
    p('stage1', 'Stage 1 map', 'Smoother, stronger mid-range', 350, { hp: 1.03, tq: 1.04 }),
    p('stage2', 'Stage 2 map', 'Sharper ignition, raised limiter', 850, { hp: 1.06, tq: 1.05, redline: 1.02, heat: 1.05, shift: 0.8 }),
    p('race', 'Race ECU with quickshifter', 'Full control, near seamless shifts', 2100, { hp: 1.08, tq: 1.07, redline: 1.03, heat: 1.07, shift: 0.4 }) ] },
  { id: 'boost', name: 'Forced induction', group: 'engine', fits: (b) => ice(b) && !b.quad && b.cc >= 600 && b.layout !== 'single2t', parts: [
    p('stock', 'Naturally aspirated', 'As the factory intended', 0),
    p('super', 'Centrifugal supercharger', 'Boost that climbs with revs', 6900, { hp: 1.32, tq: 1.22, kg: 9, heat: 1.35, loud: 1.05 }),
    p('turbo', 'Turbocharger', 'Huge torque, some lag, a lot of heat', 8900, { hp: 1.48, tq: 1.5, kg: 14, heat: 1.6, redline: 0.96 }) ] },
  { id: 'intake', name: 'Intake', group: 'engine', fits: ice, parts: [
    p('stock', 'Stock airbox', 'Quiet and sealed', 0),
    p('stacks', 'Velocity stacks', 'Better breathing at high rpm', 480, { hp: 1.02, loud: 1.08 }),
    p('ram', 'Ram-air system', 'Pressurised airbox', 1100, { hp: 1.035, loud: 1.05 }) ] },
  { id: 'filter', name: 'Air filter', group: 'engine', fits: ice, parts: [
    p('stock', 'Paper element', 'Standard', 0), p('foam', 'Oiled foam', 'Keeps sand and dust out', 60, { hp: 1.005 }), p('flow', 'High-flow cotton', 'Lower restriction', 120, { hp: 1.012 }) ] },
  { id: 'exhaust', name: 'Exhaust', group: 'engine', fits: ice, parts: [
    p('stock', 'Stock system', 'Quiet, heavy, with a catalyst', 0),
    p('slip', 'Carbon slip-on', 'Lighter with more bark', 650, { hp: 1.02, kg: -2.5, loud: 1.2 }),
    p('full', 'Titanium full system', 'Header-back race exhaust', 1900, { hp: 1.05, tq: 1.03, kg: -5, loud: 1.4 }),
    p('twin', 'Twin megaphones', 'Dual outlets, classic howl', 1400, { hp: 1.03, kg: -1, loud: 1.45 }),
    p('offroad', 'Off-road spark arrestor', 'Short and tucked in, strong bottom end', 720, { tq: 1.05, hp: 1.01, kg: -2, loud: 1.25 }),
    p('open', 'Open pipes', 'No silencer at all', 300, { hp: 1.01, kg: -6, loud: 1.75 }) ] },
  { id: 'cooling', name: 'Cooling', group: 'engine', parts: [
    p('stock', 'Stock cooling', 'Adequate for stock power', 0), p('rad', 'Oversize radiators', 'Holds temperature under load', 420, { heat: 0.72, kg: 0.8 }), p('race', 'Race radiators and oil cooler', 'For boosted engines', 1200, { heat: 0.5, kg: 1.8 }) ] },
  { id: 'clutch', name: 'Clutch', group: 'engine', fits: (b) => ice(b) && !b.quad?.cvt, parts: [
    p('stock', 'Stock clutch', 'Standard plates', 0), p('slipper', 'Slipper clutch', 'Tames wheel hop on downshifts', 600, { clutch: 1.15 }), p('race', 'Billet race clutch', 'Bites harder, survives abuse', 1300, { clutch: 1.45, shift: 0.85 }) ] },
  { id: 'suspension', name: 'Suspension', group: 'chassis', parts: [
    p('stock', 'Stock suspension', 'Built to a price', 0),
    p('sport', 'Cartridge fork and shock', 'Firmer, better controlled', 1100, { damping: 1.2, stability: 1.05 }),
    p('race', 'Factory race suspension', 'Low friction, full adjustment', 3900, { damping: 1.35, travel: 1.03, kg: -1.5, stability: 1.1 }),
    p('long', 'Long-travel conversion', 'Extra travel for jumps and rocks', 1700, { travel: 1.25, damping: 1.15, kg: 1 }) ] },
  { id: 'brakes', name: 'Brake system', group: 'brakes', parts: [
    p('stock', 'Standard hydraulic', 'Factory system', 0), p('perf', 'High-performance system', 'Stronger pistons and a firmer lever', 980, { brake: 1.12, line: 1.15, fade: 1.08 }), p('race', 'Racing system', 'Maximum force, needs careful fingers', 2600, { brake: 1.26, line: 1.35, fade: 1.2, kg: -0.6 }) ] },
  { id: 'discs', name: 'Brake discs', group: 'brakes', parts: [
    p('stock', 'Stock discs', 'Drilled steel', 0), p('wave', 'Wave discs', 'Lighter, clean mud off the pads', 240, { bheat: 0.95, kg: -0.5, steer: 1.01 }), p('oversize', 'Oversize discs', 'More leverage and more metal to soak up heat', 420, { brake: 1.1, bheat: 1.3, kg: 0.6 }), p('float', 'Floating race discs', 'Stay flat when glowing hot', 890, { brake: 1.06, bheat: 1.55, fade: 1.1 }) ] },
  { id: 'calipers', name: 'Brake calipers', group: 'brakes', parts: [
    p('stock', 'Stock calipers', 'Factory pistons', 0), p('four', 'Four-piston calipers', 'Even pressure across the pad', 480, { brake: 1.07 }), p('radial', 'Radial four-piston', 'Stiff mounting, precise feel', 900, { brake: 1.11, line: 1.1 }), p('mono', 'Monobloc calipers', 'Machined from one billet', 1650, { brake: 1.17, line: 1.2, kg: -0.4 }) ] },
  { id: 'pads', name: 'Brake pads', group: 'brakes', parts: [
    p('stock', 'Organic pads', 'Gentle, work from cold, fade early', 0), p('sinter', 'Sintered pads', 'Strong wet and dry', 70, { brake: 1.07, fade: 1.2 }), p('ceramic', 'Ceramic pads', 'Quiet and steady with heat', 140, { brake: 1.03, fade: 1.4 }), p('racepad', 'Race compound', 'Weak until hot, then ferocious', 210, { brake: 1.2, fade: 1.65, cold: 0.62 }) ] },
  { id: 'master', name: 'Master cylinder', group: 'brakes', parts: [
    p('stock', 'Stock master cylinder', 'Axial pump', 0), p('radial', 'Radial master cylinder', 'More pressure for the same squeeze', 330, { brake: 1.05, line: 1.2, free: 0.8 }), p('ratio', 'Adjustable-ratio radial', 'Race pump with a very short throw', 620, { brake: 1.09, line: 1.4, free: 0.55 }) ] },
  { id: 'lines', name: 'Brake lines', group: 'brakes', parts: [
    p('stock', 'Rubber hoses', 'Swell a little under pressure', 0), p('steel', 'Braided steel lines', 'Firm lever, faster response', 130, { line: 1.35, free: 0.85 }), p('kevlar', 'Kevlar race lines', 'Lightest and firmest', 260, { line: 1.55, free: 0.75, kg: -0.2 }) ] },
  { id: 'levers', name: 'Levers', group: 'brakes', parts: [
    p('stock', 'Stock levers', 'Full length', 0), p('short', 'Shorty levers', 'Two-finger length', 90), p('fold', 'Folding adjustable levers', 'Survive a crash, wide reach adjustment', 170) ] },
  { id: 'handbrake', name: 'Rear handbrake', group: 'brakes', parts: [
    p('stock', 'Foot pedal only', 'Rear brake under your right boot', 0), p('hand', 'Left-hand lever', 'Second lever under the clutch works the rear brake', 380, { brakeR: 1.12 }), p('thumb', 'Thumb brake', 'Paddle by your left thumb, usable at full lean', 340, { brakeR: 1 }) ] },
  { id: 'tires', name: 'Tires', group: 'chassis', parts: [
    p('stock', 'Stock tires', 'Matched to the bike', 0), p('street', 'Street radials', 'Good dry and wet grip', 280), p('slick', 'Racing slicks', 'Enormous dry grip, useless in the wet', 520),
    p('rain', 'Rain tires', 'Deep channels for standing water', 460), p('dual', 'Dual-sport 50/50', 'One tire for everything', 260), p('mxsoft', 'Motocross, soft terrain', 'Tall paddles for mud and sand', 240),
    p('mxhard', 'Motocross, hard terrain', 'Close blocks for hardpack', 240), p('enduro', 'Enduro gummy', 'Sticks to roots, rocks and logs', 290), p('winter', 'Studded winter tires', 'Carbide studs for snow and ice', 420) ] },
  { id: 'weight', name: 'Lightweight parts', group: 'chassis', parts: [
    p('stock', 'Standard hardware', 'Steel and aluminium', 0), p('alu', 'Aluminium kit', 'Subframe, stems, pegs', 900, { kg: -3 }), p('ti', 'Titanium and carbon kit', 'Fasteners, axles, subframe', 3400, { kg: -8, inertia: 0.95 }) ] },
  { id: 'rims', name: 'Rims', group: 'visual', parts: [
    p('stock', 'Stock wheels', 'Factory design', 0), p('spoke', 'Wire spokes', 'Laced wheels', 500, { kg: 0.6 }), p('cast5', 'Five-spoke cast', 'Clean and strong', 600), p('forged', 'Forged ten-spoke', 'Lower rotating mass', 1900, { kg: -2.5, steer: 1.06 }), p('solid', 'Solid discs', 'Full covers', 900, { kg: 1.5 }) ] },
  { id: 'bars', name: 'Handlebars', group: 'visual', parts: [
    p('stock', 'Stock bars', 'Factory bend', 0), p('clip', 'Clip-ons', 'Low, committed position', 260, { drag: 0.96, lean: 1.02 }), p('mxbar', 'Oversize motocross bars', 'Wide leverage with crossbar pad', 180, { steer: 1.08 }), p('high', 'High-rise bars', 'Upright and relaxed', 210, { drag: 1.05, steer: 0.97 }), p('ape', 'Ape hangers', 'Hands to the sky', 320, { drag: 1.12, steer: 0.9 }) ] },
  { id: 'mirrors', name: 'Mirrors', group: 'visual', fits: (b) => !isQuad(b.cat), parts: [
    p('stock', 'Stock mirrors', 'As delivered', 0), p('none', 'No mirrors', 'Track use', 0, { kg: -0.6 }), p('barend', 'Bar-end mirrors', 'Round and low', 120), p('sport', 'Folding sport mirrors', 'Slim stalks', 150) ] },
  { id: 'seat', name: 'Seat', group: 'visual', parts: [
    p('stock', 'Stock seat', 'Factory foam', 0), p('race', 'Race foam', 'Thin and grippy', 190, { kg: -0.8 }), p('comfort', 'Touring comfort seat', 'Wide and plush', 330, { kg: 1 }), p('solo', 'Solo cowl', 'Single seat with tail hump', 280, { kg: -0.5 }) ] },
  { id: 'fairing', name: 'Fairing', group: 'visual', fits: (b) => !isDirt(b.cat), parts: [
    p('stock', 'Stock bodywork', 'Factory shape', 0), p('naked', 'Stripped', 'No fairing at all', 0, { kg: -4, drag: 1.12 }), p('bikini', 'Fly screen', 'Small headlight cowl', 240, { drag: 0.98 }), p('full', 'Full race fairing', 'Wraps the engine, cuts drag', 1500, { drag: 0.88, kg: 3 }), p('tall', 'Tall touring screen', 'Out of the wind', 380, { drag: 0.95, kg: 1.2 }) ] },
  { id: 'lights', name: 'Lights', group: 'visual', parts: [
    p('stock', 'Stock lights', 'Factory equipment', 0), p('led', 'LED headlight', 'Brighter, whiter beam', 220), p('glow', 'LED underglow', 'Coloured light under the frame', 260), p('spots', 'Auxiliary spotlights', 'Two extra beams for night riding', 340, { kg: 0.8 }) ] },
  { id: 'plate', name: 'Number plate', group: 'visual', fits: (b) => !isQuad(b.cat), parts: [
    p('stock', 'Standard plate', 'Rear hanger', 0), p('tidy', 'Tail tidy', 'Small and tucked', 90), p('none', 'No plate', 'Closed course only', 0) ] },
  { id: 'guards', name: 'Handguards', group: 'offroad', fits: (b) => isOffroad(b.cat) || b.cat === 'supermoto', parts: [
    p('stock', 'Stock', 'As delivered', 0), p('shield', 'Plastic shields', 'Stops roost', 60), p('wrap', 'Aluminium wrap-around', 'Survives trees', 130, { kg: 0.7 }), p('none', 'None', 'Bare levers', 0) ] },
  { id: 'protection', name: 'Protection', group: 'offroad', fits: (b) => dirt(b) || b.cat === 'adventure', parts: [
    p('stock', 'Stock', 'As delivered', 0), p('skid', 'Skid plate', 'Slides over rocks and logs', 150, { kg: 1.4 }), p('full', 'Full armour', 'Skid plate, radiator braces, disc guards', 420, { kg: 3.2 }), p('crash', 'Crash bars', 'Tubular engine guards', 360, { kg: 4.5 }) ] },
];
export const slotsFor = (b: Bike) => SLOTS.filter((s) => !s.fits || s.fits(b));

export type Finish = 'gloss' | 'metallic' | 'matte' | 'pearl' | 'chrome';
export const GRAPHICS = ['none', 'factory', 'slash', 'retro', 'camo', 'splatter', 'hex', 'flames', 'checker', 'fade', 'pinstripe', 'topo'] as const;
export const STICKERS = ['none', 'bolt', 'star', 'skull', 'crown', 'eagle', 'wrench', 'mountain'] as const;
export interface Build {
  name: string; bike: string; parts: Partial<Record<SlotId, string>>;
  paint: { c1: string; c2: string; frame: string; rim: string; seat: string; finish: Finish; graphic: string; sticker: string; number: string; plate: string; led: string };
  tune: { stiffF: number; stiffR: number; damp: number; rebound: number; height: number; gearing: number; brakeBias: number; pressF: number; pressR: number; reach: number; /** Tyre pressure, 1 = recommended. */ tireF: number; tireR: number };
  elec?: Elec;
}
/** Brake and traction electronics, stored with each build. */
export interface Elec { absF: boolean; absR: boolean; absLevel: number; cbs: boolean; tc: boolean; resp: number; }
/** Dirt machines leave the factory with a free rear wheel so it can be steered on the brake. */
export const stockElec = (b: Bike): Elec => ({ absF: true, absR: !isDirt(b.cat) && b.cat !== 'supermoto', absLevel: 1, cbs: b.cat === 'touring' || b.cat === 'utility', tc: true, resp: 1 });
/** Adjustable ABS needs modern electronics or a race brake system. */
export const absAdjustable = (b: Bike, build: Build) => (b.year >= 2015 && !isDirt(b.cat) && b.price > 9000) || build.parts.brakes === 'race' || build.parts.ecu === 'race';
export const elecOf = (build: Build, b: Bike): Elec => { const e = { ...stockElec(b), ...build.elec }; if (!absAdjustable(b, build)) e.absLevel = 1; return e; };
const RIM: Partial<Record<Category, string>> = { mx: '#22252a', classic: '#c9ccd0', cruiser: '#2a2b2d', custom: '#c9ccd0', supermoto: '#101113' };
export function stockBuild(b: Bike): Build {
  const mx = b.cat === 'mx' || b.cat === 'supermoto' || b.cat === 'enduro';
  return { name: 'Stock', bike: b.id, parts: {}, paint: { c1: b.c1, c2: b.c2, frame: b.brand === 'KTM' ? '#f26a10' : b.brand === 'Ducati' && b.year > 2000 ? '#9b1022' : mx ? '#3b3e43' : '#17181a', rim: RIM[b.cat] ?? '#17181a', seat: '#16171a', finish: b.cat === 'classic' || b.cat === 'custom' ? 'metallic' : 'gloss', graphic: 'factory', sticker: 'none', number: String((b.cc || 80) % 97 + 3), plate: 'CSTR 01', led: '#3fd0ff' },
    tune: { stiffF: 1, stiffR: 1, damp: 1, rebound: 1, height: 0, gearing: 1, brakeBias: 0.65, pressF: 1, pressR: 1, reach: 0, tireF: 1, tireR: 1 }, elec: stockElec(b) };
}
export const partOf = (build: Build, slot: SlotId): Part => { const s = SLOTS.find((x) => x.id === slot)!; return s.parts.find((x) => x.id === build.parts[slot]) ?? s.parts[0]; };

const OLD_BRAKES: Record<string, [SlotId, string][]> = { pads: [['pads', 'sinter'], ['lines', 'steel']], oversize: [['discs', 'oversize']] };
/** Brake kits used to be one slot. Move saved builds and purchases onto the separate parts. */
export function migrateParts(parts: Partial<Record<SlotId, string>>) { const o = OLD_BRAKES[parts.brakes ?? '']; if (o) { parts.brakes = 'stock'; for (const [k, v] of o) parts[k] ??= v; } return parts; }
export const migrateOwned = (l: string[]) => [...new Set(l.flatMap((x) => { const o = x.startsWith('brakes:') && OLD_BRAKES[x.slice(7)]; return o ? o.map(([k, v]) => `${k}:${v}`) : [x]; }))];
