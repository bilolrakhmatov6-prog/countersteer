import { clamp } from '../core/math';
import type { Controls } from '../sim/Motorcycle';
export type Action = 'throttle' | 'front' | 'rear' | 'clutch' | 'wheelie' | 'wheelie2' | 'left' | 'right' | 'gearUp' | 'gearDown' | 'forward' | 'back' | 'reverse' | 'ignition' | 'kick' | 'camera' | 'reset' | 'lookBack' | 'horn' | 'lights' | 'pause' | 'map' | 'gate';
export const ACTIONS: [Action, string][] = [['throttle', 'Accelerate'], ['front', 'Front brake lever'], ['rear', 'Rear brake pedal'], ['clutch', 'Clutch lever'], ['wheelie', 'Wheelie control'], ['wheelie2', 'Wheelie control, second key'], ['left', 'Lean or steer left'], ['right', 'Lean or steer right'], ['gearDown', 'Gear down'], ['gearUp', 'Gear up'], ['forward', 'Weight forward'], ['back', 'Weight back'], ['reverse', 'Back up'], ['kick', 'Kickstarter, hold and let go'], ['ignition', 'Electric starter and kill switch'], ['camera', 'Change camera'], ['reset', 'Reset vehicle'], ['lookBack', 'Look behind'], ['horn', 'Horn'], ['lights', 'Headlight'], ['map', 'Map size'], ['gate', 'Drop checkpoint'], ['pause', 'Pause']];
export type Binds = Record<Action, string>;
export const defaultBinds = (): Binds => ({ throttle: 'KeyW', front: 'KeyS', rear: 'Space', clutch: 'ShiftLeft', wheelie: 'ControlLeft', wheelie2: 'KeyX', left: 'KeyA', right: 'KeyD', gearDown: 'KeyQ', gearUp: 'KeyE', forward: 'ArrowUp', back: 'ArrowDown', reverse: 'KeyZ', ignition: 'KeyK', kick: 'KeyF', camera: 'KeyC', reset: 'KeyR', lookBack: 'KeyB', horn: 'KeyH', lights: 'KeyL', map: 'KeyM', gate: 'KeyG', pause: 'Escape' });
/** Lay saved keys over the defaults. Old saves had S on both brakes and Space on the front one, so those two always start fresh. */
export function mergeBinds(saved: Partial<Record<string, string>> | undefined, old: boolean): Binds {
  const d = defaultBinds(), b = { ...d }; if (!saved) return b; for (const [a] of ACTIONS) { const v = saved[a]; if (typeof v === 'string' && !(old && a === 'front')) b[a] = v; }
  // an action added since the save was made must not land on a key the rider already uses
  for (const [a] of ACTIONS) if (saved[a] === undefined && ACTIONS.some(([o]) => o !== a && saved[o] === b[a])) b[a] = ['KeyF', 'KeyV', 'KeyJ', 'KeyT', 'KeyN', 'KeyY', 'KeyU'].find((k) => !Object.values(b).includes(k)) ?? b[a];
  if (old) for (const [a] of ACTIONS) if (b[a] !== d[a] && ACTIONS.some(([o]) => o !== a && b[o] === b[a])) b[a] = d[a]; return b;
}
const NAMES: Record<string, string> = { ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', Escape: 'Esc', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']' };
export const keyName = (c: string) => NAMES[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad(.+)/, 'Num $1').replace(/^Arrow(.*)/, '$1 arrow');
/** Keyboard, gamepad and touch merged into analogue motorcycle controls. */
export class Input {
  binds = defaultBinds(); private down = new Set<string>(); private hit = new Set<Action>(); private gp: boolean[] = []; orbit = { x: 0, y: 0, t: 0 }; touch = { steer: 0, throttle: 0, front: 0, rear: 0, clutch: 0, wheelie: 0, kick: 0, active: false }; pad = ''; enabled = false; private st = 0; private th = 0; private re = 0; private fr = 0; private cl = 0; private ctrlAt = -1e9; private sh = 0; onAny: (() => void) | null = null; sens = 1; capture: ((c: string) => void) | null = null;
  constructor(el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; } if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const used = Object.values(this.binds).includes(e.code); if (e.code.startsWith('Control')) this.ctrlAt = performance.now();
      if (this.enabled && (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab' || (used && (e.ctrlKey || e.altKey)))) e.preventDefault(); // Ctrl is a riding control here, so Ctrl+S or Ctrl+D must not open browser dialogs
      if (e.repeat || e.metaKey || (e.ctrlKey && !this.enabled && !e.code.startsWith('Control'))) return; this.onAny?.(); this.down.add(e.code); for (const [a, c] of Object.entries(this.binds)) if (c === e.code) this.hit.add(a as Action);
    });
    // Browsers close the tab on Ctrl+W and pages cannot cancel that, only ask first
    addEventListener('beforeunload', (e) => { if (this.enabled && performance.now() - this.ctrlAt < 60000 && [...this.down].some((c) => c.startsWith('Control'))) { e.preventDefault(); this.clear(); } });
    addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => this.down.clear());
    let drag = false; el.addEventListener('pointerdown', (e) => { this.onAny?.(); if (e.pointerType === 'mouse' || !this.enabled) { drag = true; el.setPointerCapture(e.pointerId); } }); el.addEventListener('pointerup', () => (drag = false)); el.addEventListener('pointercancel', () => (drag = false)); el.addEventListener('pointermove', (e) => { if (drag) { this.orbit.x -= e.movementX * 0.005; this.orbit.y = clamp(this.orbit.y + e.movementY * 0.004, -0.5, 1.2); this.orbit.t = 2.5; } });
  }
  private on(a: Action) { return this.down.has(this.binds[a]); }
  press(a: Action) { this.hit.add(a); }
  take(a: Action) { const h = this.hit.has(a); this.hit.delete(a); return h; }
  clear() { this.hit.clear(); this.down.clear(); }
  update(dt: number, c: Controls, speed: number) {
    const n = (a: Action) => (this.on(a) ? 1 : 0), T = this.touch; let steer = n('right') - n('left'), thr = n('throttle'), fr = n('front'), re = n('rear'), cl = n('clutch'), wh = n('wheelie') || n('wheelie2'), rev = n('reverse'), kick = this.on('kick') || (T.active && T.kick > 0), sh = n('forward') - n('back'), analog = false;
    if (T.active) { steer = steer || T.steer; thr = Math.max(thr, T.throttle); fr = Math.max(fr, T.front); re = Math.max(re, T.rear); cl = Math.max(cl, T.clutch); wh = Math.max(wh, T.wheelie); if (T.steer) analog = true; }
    const g = [...(navigator.getGamepads?.() ?? [])].find((x) => x && x.connected); this.pad = g ? g.id : ''; if (g) { const dz = (v: number) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88), b = (i: number) => g.buttons[i]?.value ?? 0, sx = dz(g.axes[0] ?? 0); if (sx) { steer = Math.sign(sx) * Math.pow(Math.abs(sx), 1.35); analog = true; } thr = Math.max(thr, b(7)); fr = Math.max(fr, b(6)); re = Math.max(re, b(0)); wh = Math.max(wh, b(1)); cl = Math.max(cl, b(4)); const sy = dz(g.axes[1] ?? 0); if (sy) sh = clamp(-sy, -1, 1); if (b(15) > 0.5) kick = true; if (sy > 0.6 && b(4) > 0.5 && Math.abs(speed) < 1.6) rev = 1; const rx = dz(g.axes[2] ?? 0), ry = dz(g.axes[3] ?? 0); if (rx || ry) { this.orbit.x -= rx * dt * 2.6; this.orbit.y = clamp(this.orbit.y + ry * dt * 1.6, -0.5, 1.2); this.orbit.t = 1; } const map: [number, Action][] = [[5, 'gearUp'], [2, 'gearDown'], [3, 'camera'], [8, 'reset'], [9, 'pause'], [12, 'lights'], [11, 'lookBack'], [10, 'horn'], [13, 'map'], [14, 'ignition'], [15, 'gate']]; for (const [i, a] of map) { const p = !!g.buttons[i]?.pressed; if (p && !this.gp[i]) { this.hit.add(a); this.onAny?.(); } this.gp[i] = p; } }
    // keyboards are on/off, so ramp them like a wrist and a body would
    const to = (v: number, t: number, up: number, dn: number) => v + clamp(t - v, -dn * dt, up * dt); if (analog) this.st = steer * this.sens; else { const s = steer * (1 - 0.18 * clamp(speed / 60)), rv = Math.sign(s) !== Math.sign(this.st) && this.st !== 0; this.st = to(this.st, s, (rv ? 6 : 3.4) * this.sens, (rv ? 6 : 3.4) * this.sens); }
    this.th = to(this.th, thr, 5, 9); this.fr = to(this.fr, fr, 3.4, 9); this.re = to(this.re, re, 4.2, 9); this.sh = to(this.sh, sh, 5, 6);
    this.cl = to(this.cl, cl, 9, Math.abs(speed) < 4 ? 1.5 : 4.5); // fingers let the clutch out slowly from a standstill
    c.steer = clamp(this.st, -1, 1); c.throttle = this.th; c.front = this.fr; c.rear = this.re; c.clutch = this.cl; c.shift = this.sh; c.wheelie = wh; c.kick = kick; c.reverse = rev && !fr && !re && thr < 0.05 ? 1 : 0; if (this.take('gearUp')) c.up = true; if (this.take('gearDown')) c.down = true;
    this.orbit.t -= dt; if (this.orbit.t < 0 && speed > 2) { this.orbit.x *= Math.exp(-dt * 3); this.orbit.y *= Math.exp(-dt * 3); }
  }
  get lookBack() { return this.on('lookBack') || !!this.gp[11]; } get horn() { return this.on('horn') || !!this.gp[10]; }
  rumble(s: number, w: number, ms: number) { for (const g of navigator.getGamepads?.() ?? []) { const v = (g as unknown as { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } })?.vibrationActuator; v?.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(s), weakMagnitude: clamp(w) }).catch(() => {}); } }
}
