import { bikeById, BIKE_BY_ID, STARTER_BIKES, vehicleOf, type Vehicle } from '../data/bikes';
import { elecOf, migrateOwned, migrateParts, partOf, SLOTS, stockBuild, stockElec, type Build, type Elec, type SlotId } from '../data/parts';
import { Condition, type CondSave } from '../sim/condition';
import { defaultOutfit, type Outfit } from '../data/outfit';
import type { Quality } from '../render/shared';
import { defaultBinds, mergeBinds, type Binds } from './input';
/** One set of controls per kind of vehicle, plus a custom one that applies to everything when chosen. */
export type CtlId = Vehicle | 'custom';
export interface CtlProfile { binds: Binds; auto: boolean; autoClutch: boolean; wheelieAssist: boolean; sens: number; }
export interface Settings { quality: Quality; mph: boolean; assist: number; ctlMode: 'auto' | CtlId; ctl: Record<CtlId, CtlProfile>; fov: number; blur: number; shake: number; master: number; engine: number; effects: number; traffic: number; dynRes: boolean; fps: boolean; /** Free rides begin with the engine off. */ manual: boolean; /** Dirt, wear and damage build up. */ wear: boolean; /** Water beads on bodywork and kit. */ drops: boolean; }
export interface CustomCourse { id: string; name: string; map: string; pts: [number, number][]; loop: boolean; laps: number; }
export interface Stats { dist: number; time: number; air: number; bestAir: number; wheelie: number; bestWheelie: number; stoppie: number; top: number; crashes: number; races: number; wins: number; golds: number; near: number; mud: number; hills: number; mods: number; night: number; storm: number; online: number; gates: number; resets: number; quad: number; }
export interface Best { time: number; lap: number; medal: number; bike: string; }
export interface Profile { v: 1; cash: number; xp: number; sandbox: boolean; bike: string; /** Machines taken out so far. Every machine is free; this only counts towards the Collector award. */ owned: string[]; parts: Record<string, string[]>; garage: Record<string, { active: number; builds: Build[] }>; outfit: Outfit; best: Record<string, Best>; disc: string[]; ach: string[]; stats: Stats; custom: CustomCourse[]; settings: Settings; seen: boolean; /** Dirt, wear and damage per machine, and what is on the rider's kit. */ cond: Record<string, CondSave>; kit: Pick<CondSave, 'rMud' | 'rDust' | 'rWet'> | null; }
const KEY = 'countersteer.profile', GH = 'countersteer.ghost.';
const guessQuality = (): Quality => { const m = matchMedia?.('(pointer: coarse)').matches; const c = navigator.hardwareConcurrency ?? 4; return m || c <= 2 ? 'low' : c <= 6 ? 'medium' : 'high'; };
const ctl = (sens: number, x: Partial<CtlProfile> = {}): CtlProfile => ({ binds: defaultBinds(), auto: true, autoClutch: true, wheelieAssist: true, sens, ...x });
export const defaultCtl = (id: CtlId) => ctl({ moto: 1, dirt: 1.15, atv: 0.9, custom: 1 }[id]);
export const defaultSettings = (): Settings => ({ quality: guessQuality(), mph: false, assist: 1, ctlMode: 'auto', ctl: { moto: defaultCtl('moto'), dirt: defaultCtl('dirt'), atv: defaultCtl('atv'), custom: defaultCtl('custom') }, fov: 62, blur: 0.7, shake: 1, master: 0.8, engine: 0.9, effects: 0.9, traffic: 1, dynRes: true, fps: false, manual: true, wear: true, drops: true });
const stats = (): Stats => ({ dist: 0, time: 0, air: 0, bestAir: 0, wheelie: 0, bestWheelie: 0, stoppie: 0, top: 0, crashes: 0, races: 0, wins: 0, golds: 0, near: 0, mud: 0, hills: 0, mods: 0, night: 0, storm: 0, online: 0, gates: 0, resets: 0, quad: 0 });
const fresh = (): Profile => ({ v: 1, cash: 6000, xp: 0, sandbox: false, bike: STARTER_BIKES[0], owned: [...STARTER_BIKES], parts: {}, garage: {}, outfit: defaultOutfit(), best: {}, disc: [], ach: [], stats: stats(), custom: [], settings: defaultSettings(), seen: false, cond: {}, kit: null });
interface OldSettings { auto?: boolean; abs?: boolean; tc?: boolean; sens?: number; binds?: Partial<Record<string, string>>; }
/** Saves from before each vehicle had its own controls, separate brakes and per-build electronics. */
function upgrade(p: Profile): Settings {
  const d = defaultSettings(), o = (p.settings ?? {}) as Partial<Settings> & OldSettings, { auto, abs, tc, sens, binds, ...rest } = o, s = { ...d, ...rest } as Settings, old = !o.ctl; s.ctl = {} as Settings['ctl'];
  for (const id of ['moto', 'dirt', 'atv', 'custom'] as CtlId[]) { const c = { ...defaultCtl(id), ...o.ctl?.[id] }; c.binds = mergeBinds(old ? binds : o.ctl?.[id]?.binds, old); if (old) { if (auto === false) c.auto = false; if (sens) c.sens *= sens; } s.ctl[id] = c; }
  for (const g of Object.values(p.garage ?? {})) for (const b of g.builds) { migrateParts(b.parts); b.tune = { ...stockBuild(bikeById(b.bike)).tune, ...b.tune }; if (!b.elec) { b.elec = stockElec(bikeById(b.bike)); if (abs === false) b.elec.absF = b.elec.absR = false; if (tc === false) b.elec.tc = false; } }
  for (const k of Object.keys(p.parts ?? {})) p.parts[k] = migrateOwned(p.parts[k]); return s;
}
function load(): Profile { try { const s = localStorage.getItem(KEY); if (s) { const p = JSON.parse(s) as Profile, f = fresh(); return { ...f, ...p, stats: { ...f.stats, ...p.stats }, settings: upgrade(p), outfit: { ...f.outfit, ...p.outfit }, owned: (p.owned ?? []).filter((i) => BIKE_BY_ID.has(i)).concat(p.owned?.length ? [] : STARTER_BIKES) }; } } catch { /* storage unavailable */ } return fresh(); }
export const profile = load(); let timer = 0; let subs: (() => void)[] = []; export let version = 0;
export const changed = () => { version++; subs.forEach((f) => f()); clearTimeout(timer); timer = window.setTimeout(flush, 400); };
export const flush = () => { try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* storage full or blocked */ } };
export const subscribe = (f: () => void) => { subs.push(f); return () => { subs = subs.filter((x) => x !== f); }; };
export const resetProfile = () => { const s = profile.settings; Object.assign(profile, fresh(), { settings: s, seen: true }); try { for (const k of Object.keys(localStorage)) if (k.startsWith(GH)) localStorage.removeItem(k); } catch { /* ignore */ } changed(); };
addEventListener('pagehide', flush);
export const ownsPart = (bike: string, slot: SlotId, id: string) => profile.sandbox || id === 'stock' || (SLOTS.find((s) => s.id === slot)?.parts.find((p) => p.id === id)?.price ?? 1) === 0 || !!profile.parts[bike]?.includes(slot + ':' + id);
export const slot = (bike: string) => (profile.garage[bike] ??= { active: 0, builds: [stockBuild(bikeById(bike))] });
export const activeBuild = (bike = profile.bike): Build => { const g = slot(bike); return g.builds[g.active] ?? g.builds[0]; };
/** What a machine looks like right now. The kit goes with the rider from bike to bike. */
export const loadCond = (bike: string, into = new Condition()) => { into.load({ ...profile.cond[bike], ...profile.kit }); if (!profile.cond[bike]) { into.mud.fill(0); into.dust.fill(0); into.wet.fill(0); into.scr.fill(0); into.tyre.fill(0); into.panel = into.soot = 0; } return into; };
export function storeCond(bike: string, c: Condition) { const s = c.save(); profile.cond[bike] = s; profile.kit = { rMud: s.rMud, rDust: s.rDust, rWet: s.rWet }; changed(); }
export const ctlId = (bike = profile.bike): CtlId => profile.settings.ctlMode === 'auto' ? vehicleOf(bikeById(bike)) : profile.settings.ctlMode;
/** The control set in force for the current vehicle. */
export const activeCtl = (): CtlProfile => profile.settings.ctl[ctlId()];
export const activeElec = (): Elec => { const b = activeBuild(); return elecOf(b, bikeById(b.bike)); };
export const setElec = (x: Partial<Elec>) => { const b = activeBuild(); b.elec = { ...stockElec(bikeById(b.bike)), ...b.elec, ...x }; changed(); };
export const spend = (n: number) => { if (profile.sandbox) return true; if (profile.cash < n) return false; profile.cash -= n; return true; };
export const buildValue = (b: Build) => bikeById(b.bike).price + SLOTS.reduce((a, s) => a + partOf(b, s.id).price, 0);
export const levelOf = (xp: number) => { let l = 1, need = 400, x = xp; while (x >= need) { x -= need; l++; need = Math.round(need * 1.16); } return { level: l, into: x, need }; };
export const earn = (cash: number, xp: number) => { profile.cash += Math.round(cash); profile.xp += Math.round(xp); };
// ---- ghosts: position + orientation at 10 Hz, quantised
export interface Ghost { t: number; n: number; d: Float32Array; build: Build; }
export const GH_STRIDE = 9;
export function saveGhost(id: string, time: number, rec: number[], build: Build) { const n = rec.length / GH_STRIDE, a = new Int16Array(rec.length * 1), ox = rec[0], oy = rec[1], oz = rec[2]; for (let i = 0; i < n; i++) for (let k = 0; k < GH_STRIDE; k++) { const v = rec[i * GH_STRIDE + k]; a[i * GH_STRIDE + k] = Math.max(-32767, Math.min(32767, Math.round(k < 3 ? (v - [ox, oy, oz][k]) * 10 : k < 7 ? v * 32000 : v * 100))); } const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); try { localStorage.setItem(GH + id, JSON.stringify({ time, o: [ox, oy, oz], build, d: btoa(s) })); } catch { /* no room for a ghost */ } }
export function loadGhost(id: string): Ghost | null { try { const s = localStorage.getItem(GH + id); if (!s) return null; const j = JSON.parse(s), bin = atob(j.d), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const a = new Int16Array(u.buffer), d = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { const k = i % GH_STRIDE; d[i] = k < 3 ? a[i] / 10 + j.o[k] : k < 7 ? a[i] / 32000 : a[i] / 100; } return { t: j.time, n: a.length / GH_STRIDE, d, build: { ...j.build, parts: migrateParts(j.build.parts) } }; } catch { return null; } }
// ---- achievements
export const ACHIEVEMENTS: { id: string; name: string; note: string; cash: number; test: (p: Profile) => boolean }[] = [
  { id: 'first', name: 'First kilometre', note: 'Ride one kilometre', cash: 250, test: (p) => p.stats.dist > 1000 }, { id: 'hundred', name: 'Long hauler', note: 'Ride 100 kilometres', cash: 4000, test: (p) => p.stats.dist > 1e5 },
  { id: 'air2', name: 'Hang time', note: 'Stay airborne for two seconds', cash: 800, test: (p) => p.stats.bestAir >= 2 }, { id: 'air3', name: 'Frequent flyer', note: 'Three minutes of total air time', cash: 2500, test: (p) => p.stats.air > 180 },
  { id: 'wheel', name: 'One wheel', note: 'Hold a 50 metre wheelie', cash: 600, test: (p) => p.stats.bestWheelie > 50 }, { id: 'wheel2', name: 'Unicyclist', note: 'Hold a 250 metre wheelie', cash: 3000, test: (p) => p.stats.bestWheelie > 250 }, { id: 'stop', name: 'Nose job', note: 'Hold a 15 metre stoppie', cash: 900, test: (p) => p.stats.stoppie > 15 },
  { id: 'v200', name: 'Double ton', note: 'Reach 200 km/h', cash: 500, test: (p) => p.stats.top > 55.6 }, { id: 'v300', name: 'Three hundred', note: 'Reach 300 km/h', cash: 3500, test: (p) => p.stats.top > 83.3 },
  { id: 'win', name: 'Holeshot', note: 'Win a race', cash: 1000, test: (p) => p.stats.wins >= 1 }, { id: 'win10', name: 'Factory ride', note: 'Win ten races', cash: 6000, test: (p) => p.stats.wins >= 10 }, { id: 'gold', name: 'Gold standard', note: 'Earn a gold medal', cash: 1000, test: (p) => p.stats.golds >= 1 },
  { id: 'medals', name: 'Trophy shelf', note: 'Medal on ten different courses', cash: 5000, test: (p) => Object.values(p.best).filter((b) => b.medal > 0).length >= 10 }, { id: 'hill', name: 'King of the hill', note: 'Reach the top of a hill climb', cash: 1500, test: (p) => p.stats.hills >= 1 },
  { id: 'crash', name: 'Gravity works', note: 'Crash 25 times', cash: 300, test: (p) => p.stats.crashes >= 25 }, { id: 'near', name: 'Threading the needle', note: 'Fifty near misses in traffic', cash: 2000, test: (p) => p.stats.near >= 50 }, { id: 'mud', name: 'Buried to the axles', note: 'Cover the bike in mud', cash: 400, test: (p) => p.stats.mud > 0.85 },
  { id: 'forest', name: 'Trail finder', note: 'Find every place in Northfall', cash: 5000, test: (p) => p.disc.filter((d) => d.startsWith('fo-')).length >= FOREST_POIS }, { id: 'city', name: 'New Yorker', note: 'Find 15 New York landmarks', cash: 5000, test: (p) => p.disc.filter((d) => d.startsWith('ny-')).length >= 15 }, { id: 'boro', name: 'All five', note: 'Ride in every borough', cash: 3000, test: (p) => p.disc.filter((d) => d.startsWith('boro-')).length >= 5 },
  { id: 'mods', name: 'Wrench turner', note: 'Fit ten upgrades', cash: 800, test: (p) => p.stats.mods >= 10 }, { id: 'quad', name: 'Four corners', note: 'Ride 5 km on an ATV', cash: 900, test: (p) => (p.stats.quad ?? 0) > 5000 }, { id: 'stable', name: 'Collector', note: 'Ride five different machines', cash: 2500, test: (p) => p.owned.length >= 5 }, { id: 'storm', name: 'Storm rider', note: 'Ride 5 km in a thunderstorm', cash: 1200, test: (p) => p.stats.storm > 5000 }, { id: 'night', name: 'Night shift', note: 'Ride 10 km after dark', cash: 1200, test: (p) => p.stats.night > 10000 },
  { id: 'maker', name: 'Course designer', note: 'Build and save a custom challenge', cash: 700, test: (p) => p.custom.length > 0 }, { id: 'online', name: 'Group ride', note: 'Ride with someone online', cash: 700, test: (p) => p.stats.online > 0 } ];
export let FOREST_POIS = 8; export const setForestPois = (n: number) => { FOREST_POIS = n; };
export function checkAchievements() { const out: typeof ACHIEVEMENTS = []; for (const a of ACHIEVEMENTS) if (!profile.ach.includes(a.id) && a.test(profile)) { profile.ach.push(a.id); earn(a.cash, a.cash / 4); out.push(a); } if (out.length) changed(); return out; }
