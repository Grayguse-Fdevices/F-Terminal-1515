/**
 * UAV keyboard flight controls (Beta 4). Pure logic, shared by the terminal and GrayGuse Lite.
 *  W/A/S/D  forward / left / back / right (held = move, released = hover)
 *  ↑ / ↓    altitude up / down      ← / →  rotate (yaw) left / right
 *  G        arrows switch to camera (gimbal) panning: ↑/↓ tilt, ←/→ pan
 *  Q / E    speed limit +10 % / −10 % (0–100 %, starts at 30 %)
 *  R        visible ↔ IR camera     T  payload drop (press twice within 2 s)
 * Stick values are −1…1, already scaled by the speed limit. The bridge turns them into DJI virtual-stick commands.
 */
export type UavKey = 'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'Q' | 'E' | 'G' | 'R' | 'T';
export const KEY_OF: Record<string, UavKey> = {
  KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
  KeyQ: 'Q', KeyE: 'E', KeyG: 'G', KeyR: 'R', KeyT: 'T',
};
export const HOLD_KEYS: UavKey[] = ['W', 'A', 'S', 'D', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
export const SPEED_START = 30;
export const DROP_WINDOW_MS = 2000;

export type ArrowMode = 'flight' | 'camera';
export type CameraSource = 'visible' | 'ir';
export interface Sticks { pitch: number; roll: number; yaw: number; throttle: number }
export interface Gimbal { tilt: number; pan: number }
export interface ControlState { held: UavKey[]; speed: number; arrows: ArrowMode; camera: CameraSource; dropArmedUntil: number }
export const initialControls = (): ControlState => ({ held: [], speed: SPEED_START, arrows: 'flight', camera: 'visible', dropArmedUntil: 0 });

export type ControlEvent =
  | { type: 'speed'; speed: number }
  | { type: 'arrows'; arrows: ArrowMode }
  | { type: 'camera'; camera: CameraSource }
  | { type: 'drop-armed' }
  | { type: 'drop' };

/** Key pressed (ignores auto-repeat for toggles). Returns the new state and any one-off event. */
export function keyDown(s: ControlState, k: UavKey, now: number, repeat = false): [ControlState, ControlEvent | null] {
  if (HOLD_KEYS.includes(k)) return [s.held.includes(k) ? s : { ...s, held: [...s.held, k] }, null];
  if (repeat) return [s, null];
  switch (k) {
    case 'Q': { const speed = Math.min(100, s.speed + 10); return [{ ...s, speed }, { type: 'speed', speed }]; }
    case 'E': { const speed = Math.max(0, s.speed - 10); return [{ ...s, speed }, { type: 'speed', speed }]; }
    case 'G': { const arrows: ArrowMode = s.arrows === 'flight' ? 'camera' : 'flight'; return [{ ...s, arrows, held: s.held.filter((h) => !['UP', 'DOWN', 'LEFT', 'RIGHT'].includes(h)) }, { type: 'arrows', arrows }]; }
    case 'R': { const camera: CameraSource = s.camera === 'visible' ? 'ir' : 'visible'; return [{ ...s, camera }, { type: 'camera', camera }]; }
    case 'T':
      if (now < s.dropArmedUntil) return [{ ...s, dropArmedUntil: 0 }, { type: 'drop' }];
      return [{ ...s, dropArmedUntil: now + DROP_WINDOW_MS }, { type: 'drop-armed' }];
    default: return [s, null];
  }
}
export const keyUp = (s: ControlState, k: UavKey): ControlState => (s.held.includes(k) ? { ...s, held: s.held.filter((h) => h !== k) } : s);
/** Everything released (focus lost, app left, link lost): the aircraft hovers. */
export const releaseAll = (s: ControlState): ControlState => ({ ...s, held: [] });

const axis = (held: UavKey[], plus: UavKey, minus: UavKey) => (held.includes(plus) ? 1 : 0) - (held.includes(minus) ? 1 : 0);
export function sticks(s: ControlState): Sticks {
  const k = s.speed / 100;
  const flightArrows = s.arrows === 'flight';
  return {
    pitch: axis(s.held, 'W', 'S') * k,
    roll: axis(s.held, 'D', 'A') * k,
    yaw: flightArrows ? axis(s.held, 'RIGHT', 'LEFT') * k : 0,
    throttle: flightArrows ? axis(s.held, 'UP', 'DOWN') * k : 0,
  };
}
export function gimbal(s: ControlState): Gimbal {
  if (s.arrows !== 'camera') return { tilt: 0, pan: 0 };
  return { tilt: axis(s.held, 'UP', 'DOWN'), pan: axis(s.held, 'RIGHT', 'LEFT') };
}

/** Readable command text, e.g. "FWD + RIGHT · ALT UP · YAW L · 30 %" or "HOVER". */
export function describe(s: ControlState): string {
  const st = sticks(s), g = gimbal(s);
  const parts: string[] = [];
  const horiz = [st.pitch > 0 ? 'FWD' : st.pitch < 0 ? 'BACK' : '', st.roll > 0 ? 'RIGHT' : st.roll < 0 ? 'LEFT' : ''].filter(Boolean).join(' + ');
  if (horiz) parts.push(horiz);
  if (st.throttle) parts.push(st.throttle > 0 ? 'ALT UP' : 'ALT DOWN');
  if (st.yaw) parts.push(st.yaw > 0 ? 'YAW R' : 'YAW L');
  if (g.tilt) parts.push(g.tilt > 0 ? 'CAM UP' : 'CAM DOWN');
  if (g.pan) parts.push(g.pan > 0 ? 'CAM R' : 'CAM L');
  if (s.speed === 0 && s.held.length) return 'HOVER (SPEED 0 %)';
  return parts.length ? `${parts.join(' · ')} · ${s.speed} %` : 'HOVER';
}

/** Key legend for the bottom panel (key cap, function). */
export function legend(arrows: ArrowMode): Array<[string, string]> {
  return [
    ['W', 'FORWARD'], ['A', 'LEFT'], ['S', 'BACK'], ['D', 'RIGHT'],
    ['↑', arrows === 'flight' ? 'ALT UP' : 'CAM UP'], ['↓', arrows === 'flight' ? 'ALT DOWN' : 'CAM DOWN'],
    ['←', arrows === 'flight' ? 'ROTATE L' : 'CAM L'], ['→', arrows === 'flight' ? 'ROTATE R' : 'CAM R'],
    ['Q', 'SPEED +10 %'], ['E', 'SPEED −10 %'], ['G', arrows === 'flight' ? 'ARROWS → CAMERA' : 'ARROWS → FLIGHT'],
    ['R', 'VISIBLE / IR'], ['T', 'DROP (×2)'],
  ];
}
