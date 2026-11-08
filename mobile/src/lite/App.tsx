/**
 * GrayGuse Terminal Lite – landscape, starts in Night. Apps: UAV Cockpit (DJI via this phone), Maps Offline,
 * Image Analyse, Office, Medical Logs (sync with the terminal). Everything else is on the terminal; the terminal overview opens from TERMINAL ONLINE.
 * Bottom bar = function buttons (F1 Quiet, F2 Night, F3 Isolate, F5 UAV, F6 Maps, F7 Image, F8 Office, Medical, F10 Zeroise).
 * 26.1.1: TERMINAL ONLINE in the status bar opens the live terminal overview (formerly the FT1515 app).
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { device, files, isNative, scanQr, storage } from '../shared/platform';
import { FunctionBar, NightFilter, Overlays, Panels, StatusBar, errText, toast, ui, useUi } from '../shared/Shell';
import { currentSession, ensureLinkUser, link, signIn, signOut } from './session';
import { OverviewView } from '../shared/Overview';
import type { LinkStatus } from '../shared/companion';
import { useUav } from './Uav';
import { useMaps } from './Maps';
import { useImageApp } from './ImageApp';
import { useOffice } from './Office';
import { useMedical } from './Medical';

type AppId = 'landing' | 'uav' | 'maps' | 'image' | 'office' | 'medical' | 'terminal';
const TITLES: Record<AppId, string> = { landing: 'GrayGuse Terminal Lite', uav: 'UAV Cockpit', maps: 'Maps Offline', image: 'Image Analyse', office: 'Office', medical: 'Medical Logs', terminal: 'Terminal overview' };
const useLinkStatus = (): LinkStatus => useSyncExternalStore((f) => link.onChange(f), () => link.status, () => 'unpaired' as LinkStatus);
const useOverviewAt = () => useSyncExternalStore((f) => link.onChange(f), () => link.overview?.at ?? 0, () => 0);

function SignIn({ onDone }: { onDone: () => void }) {
  const status = useLinkStatus();
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try { const r = await signIn(u, p); setP(''); toast(r.online ? 'SIGNED IN (TERMINAL)' : 'SIGNED IN (OFFLINE)', 'info'); onDone(); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  const pair = async () => { const code = await scanQr(); if (!code) return; try { await link.pair(code); toast('PAIRED WITH TERMINAL', 'info'); } catch (e) { setErr(`PAIRING: ${errText(e)}`); } };
  return (
    <div className="signin" data-testid="lite-signin">
      <div className="logo-word">› GRAYGUSE<small>TERMINAL LITE</small></div>
      <input className="field" placeholder="Username" autoCapitalize="none" autoComplete="off" value={u} onChange={(e) => setU(e.target.value)} data-testid="lite-user" />
      <input className="field" placeholder="Password" type="password" value={p} onChange={(e) => setP(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void go(); }} data-testid="lite-pass" />
      {err && <div className="c-red" data-testid="lite-err">{err}</div>}
      <button className="btn red" disabled={busy} onClick={() => void go()} data-testid="lite-signin-btn">{busy ? 'SIGNING IN…' : 'SIGN IN'}</button>
      {status === 'unpaired'
        ? <button className="btn" onClick={() => void pair()} data-testid="lite-pair">PAIR WITH TERMINAL</button>
        : <p className="small center">Terminal: {status === 'online' ? 'ONLINE – first sign-in checks your password there' : 'OFFLINE – users who signed in before can sign in'}</p>}
      {!isNative && <p className="small c-red">PREVIEW (desktop browser): DJI, pinned encryption and phone storage need the Android app.</p>}
    </div>
  );
}

export function App() {
  const linkStatus = useLinkStatus();
  const night = useUi((s) => s.night);
  const isolated = useUi((s) => s.isolated);
  const [signed, setSigned] = useState(false);
  const [app, setApp] = useState<AppId>('landing');
  const [side, setSide] = useState(true);
  useOverviewAt();
  useEffect(() => { void link.load(); void device.keepAwake(true); }, []);
  // After an offline sign-in (or a reconnect) the terminal needs the user again for the live overview and sync.
  useEffect(() => { if (signed && linkStatus === 'online') void ensureLinkUser().catch(() => { /* wrong or changed password: SYNC will say */ }); }, [signed, linkStatus]);
  // New messages on the terminal → MSG notice on the phone too.
  const seenMsg = useRef(0);
  useEffect(() => link.onChange(() => {
    const msgs = link.overview?.messages ?? [];
    const fresh = msgs.filter((m) => m.at > seenMsg.current);
    if (seenMsg.current && fresh.length) for (const m of fresh.slice(-2)) toast(`${m.kind}: ${m.from}`, 'msg', 8000);
    if (msgs.length) seenMsg.current = Math.max(seenMsg.current || Date.now() - 1, ...msgs.map((m) => m.at));
  }), []);

  const uav = useUav(signed && app === 'uav');
  const maps = useMaps(signed && app === 'maps');
  const image = useImageApp();
  const office = useOffice();
  const medical = useMedical();
  useEffect(() => { if (app === 'uav') setSide(false); }, [app]); // full camera view; arrow extends the panel

  const zeroise = async () => {
    signOut(); setSigned(false);
    await link.forget(); await files.wipeAll(); await storage.clear();
    const r = await device.lockAndExit();
    toast(`ZEROISED · ${r.detail}`, 'warn', 8000);
  };
  const fn = useMemo(() => [
    { id: 'quiet', key: 'F1', label: 'QUIET', onPress: () => ui.set({ quiet: true }) },
    { id: 'night', key: 'F2', label: 'NIGHT', on: night, onPress: () => ui.set({ night: !night }) },
    { id: 'isolate', key: 'F3', label: isolated ? 'RESTORE' : 'ISOLATE', on: isolated, onPress: () => { const v = !isolated; ui.set({ isolated: v }); link.setIsolated(v); toast(v ? 'TERMINAL LINK CUT' : 'TERMINAL LINK RESTORED', v ? 'warn' : 'info'); } },
    { id: 'uav', key: 'F5', label: 'UAV', on: app === 'uav', onPress: () => setApp('uav') },
    { id: 'maps', key: 'F6', label: 'MAPS', on: app === 'maps', onPress: () => setApp('maps') },
    { id: 'image', key: 'F7', label: 'IMAGE', on: app === 'image', onPress: () => setApp('image') },
    { id: 'office', key: 'F8', label: 'OFFICE', on: app === 'office', onPress: () => setApp('office') },
    { id: 'medical', label: 'MEDICAL', on: app === 'medical', onPress: () => setApp('medical') },
    { id: 'zeroise', label: 'ZEROISE', zero: true, onPress: () => void zeroise() },
  ], [night, isolated, app]);

  if (!signed) {
    return (
      <>
        <NightFilter />
        <div className={`gg${night ? ' night' : ''}`} style={{ gridTemplateRows: 'var(--bar-h) 1fr' }}>
          <StatusBar link={linkStatus} user={null} onLink={() => toast('SIGN IN TO SEE THE TERMINAL OVERVIEW', 'info')} />
          <div className="main"><SignIn onDone={() => { setSigned(true); setApp('landing'); }} /></div>
        </div>
        <Overlays />
      </>
    );
  }
  const landing = (
    <div className="pad" data-testid="lite-landing">
      <h1>Select an application</h1>
      <div className="tiles">
        {(['uav', 'maps', 'image', 'office', 'medical'] as AppId[]).map((a) => <button key={a} className={`tile${a === 'medical' ? ' red' : ''}`} onClick={() => setApp(a)} data-testid={`lite-tile-${a}`}>{TITLES[a]}</button>)}
      </div>
      <p className="small">Coms, Lookup, Browser and SatSystem are on the terminal. Tap <b>TERMINAL ONLINE</b> at the top for the terminal's live overview.</p>
    </div>
  );
  const o = link.overview;
  const terminalView = linkStatus === 'unpaired'
    ? <div className="pad" data-testid="lite-terminal"><h1>Terminal overview</h1><p>Not paired. Side panel › PAIR.</p></div>
    : o ? <div data-testid="lite-terminal"><OverviewView o={o} /></div>
      : <div className="pad" data-testid="lite-terminal"><h2>{linkStatus === 'isolated' ? 'ISOLATED – LINK OFF' : linkStatus === 'online' ? 'WAITING FOR THE TERMINAL…' : linkStatus === 'connecting' ? 'CONNECTING…' : 'TERMINAL OFFLINE'}</h2><p className="small">The overview is live while this phone is connected to the terminal. Retrying every 15 s.</p></div>;
  const view = app === 'uav' ? uav : app === 'maps' ? maps : app === 'image' ? image : app === 'office' ? office : app === 'medical' ? medical : null;
  // Every app keeps its own layer (state and the map survive switching); only the active one is shown.
  const layers = (
    <>
      {([['uav', uav.main], ['maps', maps.main], ['image', image.main], ['office', office.main], ['medical', medical.main]] as const).map(([id, el]) => (
        <div key={id} className="app-layer" data-active={app === id} aria-hidden={app !== id}>{el}</div>
      ))}
      {app === 'landing' && <div className="app-layer" data-active="true">{landing}</div>}
      {app === 'terminal' && <div className="app-layer" data-active="true">{terminalView}</div>}
    </>
  );
  const settings = (
    <>
      <h3>{TITLES[app]}</h3>
      {app !== 'landing' && <button className="btn" onClick={() => setApp('landing')} data-testid="lite-back">‹ BACK</button>}
      {view?.side}
      <h3>Terminal</h3>
      <p className="small">{link.paired ? `${link.paired.terminal} · ${linkStatus.toUpperCase()}` : 'NOT PAIRED'}</p>
      <div className="row">
        <button className="btn" onClick={() => void scanQr().then(async (c) => { if (c) { try { await link.pair(c); toast('PAIRED', 'info'); } catch (e) { toast(errText(e), 'warn'); } } })}>PAIR</button>
        <button className="btn" onClick={() => { signOut(); setSigned(false); }} data-testid="lite-signout">SIGN OUT</button>
      </div>
      <h3>Zeroise</h3>
      <button className="btn" onClick={() => void device.requestLockPermission()}>ALLOW SCREEN LOCK</button>
      <p className="small">Lets ZEROISE also lock this phone (asked once by Android).</p>
    </>
  );
  return (
    <>
      <NightFilter />
      <div className={`gg${night ? ' night' : ''}`}>
        <StatusBar link={linkStatus} user={currentSession()?.user ?? null} onLink={() => setApp('terminal')} extra={uav.bridge === 'on' ? <span className="pill bad">UAV BRIDGE</span> : null} />
        <Panels main={layers} side={settings} sideOpen={side} onToggle={() => setSide(!side)} />
        <FunctionBar buttons={fn} />
      </div>
      <Overlays />
    </>
  );
}
