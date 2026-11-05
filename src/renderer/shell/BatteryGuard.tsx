/**
 * Battery warnings (25 / 15 / 10 %) and the 5 % critical countdown:
 * "TERMINAL BATTERY CRITICAL - SLEEPING" for 15 s, then the computer sleeps.
 * SLEEP NOW sleeps immediately; CANCEL keeps the computer awake (asked again in 5 minutes on battery).
 * Sleep is held while piloting (UAV link up) or while Medical Logs is open.
 */
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useUi } from '../store';
import { batteryStep, COUNTDOWN_S, initialGuard } from '../../core/battery';

export function BatteryGuard() {
  const battery = useUi((s) => s.battery);
  const guard = useRef(initialGuard());
  const [left, setLeft] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  // Re-evaluate on every reading and every 30 s (for the 5-minute re-prompt).
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!battery) return;
    const ui = useUi.getState();
    const exempt = ui.uavLinked ? 'PILOTING' : ui.screen === 'shell' && ui.active === 'medical' ? 'MEDICAL LOGGING' : null;
    const [next, action] = batteryStep(guard.current, { percent: battery.level * 100, charging: battery.charging }, Date.now(), exempt);
    guard.current = next;
    if (battery.charging && left !== null) { setLeft(null); ui.toast('AC CONNECTED – SLEEP CANCELLED', 'info'); return; }
    if (!action) return;
    if (action.type === 'warn') ui.toast(`TERMINAL BATTERY LOW – ${action.level} % · CONNECT AC POWER`, 'warn', 8000);
    else if (action.type === 'held') ui.toast(`TERMINAL BATTERY CRITICAL – SLEEP HELD (${action.reason}) · CONNECT AC NOW`, 'error', 15000);
    else if (action.type === 'critical') setLeft(COUNTDOWN_S);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battery, tick]);

  useEffect(() => {
    if (left === null) return;
    if (left <= 0) { setLeft(null); api.log('warn', 'battery critical – sleeping'); void api.sys.sleep(); return; }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  if (left === null) return null;
  return (
    <div className="dialog-back battery-crit" role="alertdialog" data-testid="battery-critical">
      <div className="dialog" role="document">
        <h2 className="flash-red">TERMINAL BATTERY CRITICAL - SLEEPING</h2>
        <div className="batt-count" data-testid="battery-countdown">{left}</div>
        <p>Plug in the terminal and continue working on AC power. If you continue on battery, work may not be saved.</p>
        <div className="actions">
          <button className="btn sel" onClick={() => { setLeft(null); void api.sys.sleep(); }} data-testid="battery-sleep-now">SLEEP NOW</button>
          <button className="btn dark" onClick={() => { setLeft(null); useUi.getState().toast('SLEEP CANCELLED – TERMINAL STAYS AWAKE. CONNECT AC POWER.', 'warn', 6000); }} data-testid="battery-cancel">CANCEL</button>
        </div>
      </div>
    </div>
  );
}
