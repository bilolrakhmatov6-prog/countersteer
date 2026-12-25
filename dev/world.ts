import '@fontsource/saira-condensed/800.css';
import { Game, ui, defaultSession, type ModeId } from '../src/game/Game';
import { profile } from '../src/game/save';
const P = new URLSearchParams(location.search), W = window as any; profile.settings.quality = (P.get('q') as any) ?? 'medium'; profile.settings.dynRes = false; if (P.get('bike')) profile.bike = P.get('bike')!;
const g = new Game(document.getElementById('c') as HTMLCanvasElement); W.game = g; W.ui = ui; await g.boot(); const s = defaultSession((P.get('mode') ?? 'free') as ModeId); const map = P.get('map') as any; if (map) s.map = map; if (P.get('course')) s.course = P.get('course')!; if (P.get('wx')) s.weather = P.get('wx') as any; if (P.get('t')) s.time = +P.get('t')!; s.flow = 0; if (P.get('rivals')) s.rivals = +P.get('rivals')!;
if (P.get('sx')) s.spawn = { x: +P.get('sx')!, z: +P.get('sz')!, yaw: +(P.get('yaw') ?? 0) }; const t0 = performance.now(); if (map || P.get('course')) await g.start(s); W.loadMs = performance.now() - t0; const a = g as any; if (P.get('cam')) a.rig.id = P.get('cam'); if (P.get('spawn') && a.world) { const q = a.world.spawns[+P.get('spawn')!]; g.teleport(q.x, q.z, q.yaw); }
const orb = P.get('orb')?.split(',').map(Number); if (orb) { g.input.orbit.x = orb[0]; g.input.orbit.y = orb[1]; g.input.orbit.t = 1e9; }
// free camera: fly=x,y,z,tx,ty,tz
const fly = P.get('fly')?.split(',').map(Number); if (fly && a.rig) { const u = a.rig.update.bind(a.rig); a.rig.update = (...z: any[]) => { u(...z); const c = a.cam; c.position.set(fly[0], fly[1], fly[2]); c.up.set(0, 1, 0); c.lookAt(fly[3], fly[4], fly[5]); c.fov = +(P.get('fov') ?? 60); c.updateProjectionMatrix(); c.updateMatrixWorld(); }; }
if (P.get('thr')) { const up = g.input.update.bind(g.input); g.input.update = (dt: number, c: any, v: number) => { up(dt, c, v); c.throttle = +P.get('thr')!; c.steer = +(P.get('st') ?? 0); }; }
setTimeout(() => (W.ready = true), +(P.get('hold') ?? 3) * 1000);
