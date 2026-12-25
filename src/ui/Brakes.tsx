import { useEffect } from 'react';
import { bikeById } from '../data/bikes';
import { absAdjustable, type Build } from '../data/parts';
import { activeBuild, activeElec, setElec } from '../game/save';
import { Range, Seg, Toggle, useGame, useProfile } from './kit';

/** Electronics of the current vehicle. Shown in Settings and in the garage; both edit the same build. */
export function ElecForm() {
  const g = useGame(); useProfile(); const b = activeBuild(), bike = bikeById(b.bike), e = activeElec(), adj = absAdjustable(bike, b), on = e.absF || e.absR; const set = (x: Parameters<typeof setElec>[0]) => { setElec(x); g.applySettings(); };
  return <><Toggle label="ABS" note={on ? 'Releases a wheel that is about to lock' : 'Off. A hard squeeze can lock either wheel'} value={on} onChange={(v) => set({ absF: v, absR: v })} />
    {on && <><Toggle label="Front ABS" value={e.absF} onChange={(absF) => set({ absF })} /><Toggle label="Rear ABS" note="Off lets you slide the rear on purpose" value={e.absR} onChange={(absR) => set({ absR })} />
      {adj ? <Seg label="ABS intervention" value={e.absLevel} options={[[0, 'Early'], [1, 'Standard'], [2, 'Late, track']]} onChange={(absLevel) => set({ absLevel })} /> : <p className="help">This {bike.model} has fixed ABS. A racing brake system or race ECU adds three intervention levels.</p>}</>}
    <Toggle label="Combined braking" note="Each brake also applies some of the other one" value={e.cbs} onChange={(cbs) => set({ cbs })} /><Toggle label="Traction control" value={e.tc} onChange={(tc) => set({ tc })} />
    <Seg label="Brake response" value={e.resp} options={[[0, 'Soft'], [1, 'Normal'], [2, 'Sharp']]} onChange={(resp) => set({ resp })} /></>;
}
const pc = (v: number) => `${Math.round(v * 100)}%`;
export function BrakeTune({ b, set }: { b: Build; set: (k: keyof Build['tune'], v: number) => void }) {
  const t = b.tune, cbs = activeElec().cbs; return <><Range label="Front brake pressure" value={t.pressF} min={0.6} max={1.4} show={pc} onChange={(v) => set('pressF', v)} /><Range label="Rear brake pressure" value={t.pressR} min={0.5} max={1.6} show={pc} onChange={(v) => set('pressR', v)} /><Range label="Lever position" value={t.reach} min={-1} max={1} step={0.1} show={(v) => (Math.abs(v) < 0.05 ? 'Standard' : v < 0 ? `${pc(-v)} closer, bites sooner` : `${pc(v)} further out, more travel`)} onChange={(v) => set('reach', v)} />{cbs && <Range label="Combined brake balance" value={t.brakeBias} min={0.4} max={0.9} show={(v) => `${pc(v)} front`} onChange={(v) => set('brakeBias', v)} />}</>;
}
/** Press and hold to work the real levers and pedal in the studio. */
export function TryControls() {
  const g = useGame(), h = g.studio.hold; useEffect(() => () => { h.front = h.rear = h.clutch = 0; }, [h]); const b = bikeById(activeBuild().bike), lever = b.layout !== 'ev' && !b.quad?.cvt;
  const btn = (k: 'front' | 'rear' | 'clutch', n: string, v: 'bars' | 'foot' | 'clutch') => { const on = () => { h[k] = 1; g.studio.setView(v); }, off = () => { h[k] = 0; }; return <button type="button" className="btn" onPointerDown={on} onPointerUp={off} onPointerLeave={off} onKeyDown={(e) => { if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) on(); }} onKeyUp={off} onBlur={off}>{n}</button>; };
  return <div className="field"><span className="lab">Hold to try</span><div className="acts">{btn('front', 'Front lever', 'bars')}{btn('rear', 'Rear brake', activeBuild().parts.handbrake && activeBuild().parts.handbrake !== 'stock' ? 'clutch' : 'foot')}{lever && btn('clutch', 'Clutch', 'clutch')}</div></div>;
}
