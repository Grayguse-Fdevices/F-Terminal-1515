import { useEffect, useRef } from 'react';
import { useUi } from './store';
import { api } from './api';
import { installFKeys, setNight } from './fkeyDispatch';
import { Boot, Corrupt, Provision, SignIn } from './screens/RedScreens';
import { Shell } from './shell/Shell';
import { Overlays, QuietBlackout, ZeroisedScreen } from './shell/Overlays';
import { BatteryGuard } from './shell/BatteryGuard';
import { radioUsb } from './radioUsb';

const BOOT_MS = 1800;

export function App() {
  const screen = useUi((s) => s.screen);
  const night = useUi((s) => s.night);

  useEffect(() => {
    const off = installFKeys();
    let t: ReturnType<typeof setTimeout>;
    (async () => {
      const settings = await api.settings.get();
      useUi.getState().set({ settings, night: false });
      if (settings.nightOnStartup) void setNight(true); // spec: GrayGuse boots in Night mode
      const st = await api.auth.state();
      t = setTimeout(() => {
        useUi.getState().set({ screen: st.db === 'missing' ? 'provision' : st.db === 'corrupt' ? 'corrupt' : 'signin' });
      }, BOOT_MS);
    })();
    return () => { off(); clearTimeout(t); };
  }, []);

  // Messages and calls anywhere in GrayGuse: MSG - CELLULAR MSG / INCOMING CALL CELL / SIGNAL APP MSG / SIGNAL APP CALL.
  const smsSeen = useRef(Date.now() - 60_000);
  useEffect(() => api.signal.onMessage((m) => {
    const ui = useUi.getState();
    if (ui.screen === 'shell' && !m.outgoing) ui.toast(`SIGNAL APP MSG: ${m.fromName || m.from || 'UNKNOWN'}`, 'msg', 10000);
  }), []);
  useEffect(() => api.signal.onCall((c) => {
    const ui = useUi.getState();
    if (ui.screen === 'shell') ui.toast(`SIGNAL APP CALL: ${c.fromName || c.from || 'UNKNOWN'}`, 'msg', 12000);
  }), []);
  // Facts only the UI knows, for the FT1515 overview on paired phones (coms selection, battery).
  useEffect(() => {
    const t = setInterval(() => {
      const ui = useUi.getState();
      if (ui.screen !== 'shell') return;
      const io = radioUsb.status;
      void api.companion.ui({
        battery: ui.battery ? { percent: ui.battery.level * 100, charging: ui.battery.charging } : null,
        coms: ui.coms ? { band: ui.coms.band, channel: ui.coms.label, radio: ui.settings.radioIface, live: io.running, ptt: ui.ptt } : null,
      }).catch(() => {});
    }, 2000);
    return () => clearInterval(t);
  }, []);
  // Phone link notices anywhere in GrayGuse (incoming call, pairing request).
  useEffect(() => api.kde.onEvent((e) => {
    const ui = useUi.getState();
    if (ui.screen !== 'shell') return;
    if (e.kind === 'call' && e.event === 'ringing' && !e.cancelled) ui.toast(`INCOMING CALL CELL: ${e.contact || e.number || 'UNKNOWN'}`, 'msg', 12000);
    if (e.kind === 'call' && e.event === 'sms' && !e.cancelled) ui.toast(`CELLULAR MSG: ${e.contact || e.number || 'UNKNOWN'}`, 'msg', 10000);
    if (e.kind === 'sms') {
      // The phone pushes new texts as message lists; announce incoming ones newer than anything seen.
      const fresh = e.messages.filter((m) => m.incoming && m.date > smsSeen.current);
      if (fresh.length) {
        smsSeen.current = Math.max(...e.messages.map((m) => m.date), smsSeen.current);
        for (const m of fresh.slice(-3)) ui.toast(`CELLULAR MSG: ${m.address || 'UNKNOWN'}`, 'msg', 10000);
      }
    }
    if (e.kind === 'pair-request') ui.toast(`PAIR REQUEST FROM ${e.name} – ACCEPT IN COMS › CELLULAR`, 'warn', 10000);
  }), []);

  return (
    <>
      <div className={`gg-root${night ? ' night' : ''}`} data-testid="root" data-night={night}>
        {screen === 'boot' && <Boot />}
        {screen === 'provision' && <Provision onDone={() => useUi.getState().set({ screen: 'signin' })} />}
        {screen === 'signin' && <SignIn />}
        {screen === 'corrupt' && <Corrupt />}
        {screen === 'shell' && <Shell />}
        {screen === 'zeroised' && <ZeroisedScreen />}
        <Overlays />
        {screen !== 'boot' && <BatteryGuard />}
      </div>
      <QuietBlackout />
    </>
  );
}
