import { useEffect } from 'react';
import { useUi } from './store';
import { api } from './api';
import { installFKeys, setNight } from './fkeyDispatch';
import { Boot, Corrupt, Provision, SignIn } from './screens/RedScreens';
import { Shell } from './shell/Shell';
import { Overlays, QuietBlackout } from './shell/Overlays';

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

  // Phone link notices anywhere in GrayGuse (incoming call, pairing request).
  useEffect(() => api.kde.onEvent((e) => {
    const ui = useUi.getState();
    if (ui.screen !== 'shell') return;
    if (e.kind === 'call' && e.event === 'ringing' && !e.cancelled) ui.toast(`INCOMING CALL: ${e.contact || ''} ${e.number}`.trim(), 'warn', 10000);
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
        <Overlays />
      </div>
      <QuietBlackout />
    </>
  );
}
