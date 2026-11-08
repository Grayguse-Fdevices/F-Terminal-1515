/**
 * SysFunc Admin: system controls, colour schemes, units, user keys, users (admin only), system info.
 * Controls Windows cannot provide are shown as Linux placeholders marked *.
 */
import { useEffect, useRef, useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconPerson } from '../components/icons';
import { ColourWheel } from '../components/ColourWheel';
import { ConfirmButton } from '../components/ui';
import { useUi } from '../store';
import { api } from '../api';
import { setNight, toggleComsKill } from '../fkeyDispatch';
import { MAX_USERS } from '../../core/limits';
import { CompanionDevices } from './sysfunc/Companions';
import { Maintenance } from './sysfunc/Maintenance';
import { applyScheme } from '../scheme';
import { uid } from '../useJsonFile';
import { contrastRatio, DEFAULT_SCHEME, MIN_CONTRAST, usable, type Scheme } from '../../core/colour';
import type { UserKeyAction } from '../../core/userKeys';
import type { AdapterSummary, SysInfo } from '../../core/ipcContract';
import type { PublicUser } from '../../core/auth';
import { APPS } from './registry';

type Section = 'system' | 'display' | 'units' | 'keys' | 'users' | 'companions' | 'maint' | 'info';
const encode = (a: UserKeyAction) => (a.type === 'open-app' ? `open-app:${a.app}` : a.type);
function decode(v: string): UserKeyAction {
  if (v.startsWith('open-app:')) return { type: 'open-app', app: v.slice(9) as never };
  if (v === 'toggle-night' || v === 'toggle-quiet') return { type: v };
  return { type: 'none' };
}
const gb = (b: number | null) => (b === null ? '—' : `${(b / 1e9).toFixed(1)} GB`);

function Toggle({ on, onClick, testid, disabled }: { on: boolean; onClick: () => void; testid?: string; disabled?: boolean }) {
  return <button className={`btn${on ? ' sel' : ''}`} onClick={onClick} data-testid={testid} disabled={disabled} aria-pressed={on}>{on ? 'ON' : 'OFF'}</button>;
}

export function SysFunc({ slots, active }: AppProps) {
  const [section, setSection] = useState<Section>('system');
  const settings = useUi((s) => s.settings);
  const session = useUi((s) => s.session);
  const snap = useUi((s) => s.snapshot);
  const night = useUi((s) => s.night);
  const killed = useUi((s) => s.comsKilled);
  const isAdmin = !!session?.rights.includes('*');
  const [adapters, setAdapters] = useState<AdapterSummary | null>(null);
  const [info, setInfo] = useState<SysInfo | null>(null);
  const [vol, setVol] = useState<number | null>(null);
  const [bri, setBri] = useState<number | null>(null);
  // colour schemes
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [activeScheme, setActiveScheme] = useState<string | null>(null);
  const [bg, setBg] = useState(DEFAULT_SCHEME.bg);
  const [fg, setFg] = useState(DEFAULT_SCHEME.fg);
  const [schemeName, setSchemeName] = useState('');
  // users
  const [userList, setUserList] = useState<PublicUser[]>([]);
  const [nu, setNu] = useState({ u: '', p: '', p2: '', k: '', k2: '', admin: '' });
  const [sharedOk, setSharedOk] = useState<boolean | null>(null);
  const [initKey, setInitKey] = useState('');
  const volTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [linux, setLinux] = useState(false);
  useEffect(() => { void api.sys.platform().then((p) => setLinux(p.kind === 'linux-terminal')).catch(() => setLinux(false)); }, []);

  useEffect(() => {
    if (!active) return;
    void api.sys.adapters().then(setAdapters);
    void api.prefs.get().then((p) => { setSchemes(p.schemes); setActiveScheme(p.active); });
    void api.shared.status().then((s) => setSharedOk(s.contacts));
    if (isAdmin) void api.users.list().then(setUserList).catch(() => setUserList([]));
  }, [active, isAdmin]);
  useEffect(() => { if (active && section === 'info') void api.sys.info().then(setInfo); }, [active, section]);
  useEffect(() => {
    if (snap?.volume.kind === 'ok' && vol === null) setVol(snap.volume.value.level);
    if (snap?.brightness.kind === 'ok' && bri === null) setBri(snap.brightness.value.level);
  }, [snap, vol, bri]);

  const saveSettings = async (patch: Partial<typeof settings>) => {
    const saved = await api.settings.set({ ...settings, ...patch });
    useUi.getState().set({ settings: saved });
  };
  const savePrefs = async (list: Scheme[], act: string | null) => {
    const r = await api.prefs.set({ schemes: list, active: act });
    setSchemes(r.schemes); setActiveScheme(r.active);
    applyScheme(r.schemes.find((x) => x.id === r.active) ?? null);
  };
  const toast = useUi.getState().toast;
  const volMuted = snap?.volume.kind === 'ok' && snap.volume.value.muted;
  const wifiOn = snap?.wifi.kind === 'ok';
  const btOn = snap?.bluetooth.kind === 'ok';
  const ratio = contrastRatio(bg, fg);
  const ok = usable(bg, fg);

  const system = (
    <div className="main-body" data-testid="sys-system">
      <h1><IconPerson />System</h1>
      <div className="sys-grid">
        <span>Volume</span>
        <div className="row">
          <input type="range" min={0} max={100} value={vol ?? 0} disabled={vol === null} data-testid="sys-volume"
            onChange={(e) => { const v = Number(e.target.value); setVol(v); if (volTimer.current) clearTimeout(volTimer.current); volTimer.current = setTimeout(() => void api.sys.setVolume(v), 250); }} />
          <b>{vol === null ? '— *' : `${vol}%`}</b>
          <button className={`btn${volMuted ? ' sel' : ''}`} disabled={vol === null} onClick={() => void api.sys.setMute(!volMuted)}>{volMuted ? 'MUTED' : 'MUTE'}</button>
        </div>
        <span>Brightness</span>
        <div className="row">
          <input type="range" min={0} max={100} value={bri ?? 0} disabled={bri === null} data-testid="sys-brightness"
            onChange={(e) => { const v = Number(e.target.value); setBri(v); void api.sys.setBrightness(v); }} />
          <b>{bri === null ? <span className="star">NOT SUPPORTED ON THIS DISPLAY *</span> : `${bri}%`}</b>
        </div>
        <span>Night mode (F2)</span><div><Toggle on={night} onClick={() => void setNight(!night)} testid="sys-night" /></div>
        <span>WLAN radio</span><div><Toggle on={wifiOn} onClick={async () => { const r = await api.sys.setRadio('WiFi', !wifiOn); toast(r.ok ? `WLAN ${!wifiOn ? 'ON' : 'OFF'}` : `WLAN: ${r.detail}`, r.ok ? 'info' : 'warn'); }} /></div>
        <span>Bluetooth radio</span><div><Toggle on={btOn} onClick={async () => { const r = await api.sys.setRadio('Bluetooth', !btOn); toast(r.ok ? `BT ${!btOn ? 'ON' : 'OFF'}` : `BT: ${r.detail}`, r.ok ? 'info' : 'warn'); }} /></div>
        <span>Network isolation (F3)</span>
        <div className="row"><button className={`btn${killed ? ' sel' : ''}`} onClick={() => void toggleComsKill()} data-testid="sys-isolate">{killed ? 'ISOLATED – RESTORE' : 'ISOLATE PC'}</button>
          <span className="c-grey">Cuts WLAN, Ethernet, Bluetooth, cellular and all GrayGuse links. Press again to restore.</span></div>
        <span>Power</span>
        <div className="row">
          <ConfirmButton label="SHUT DOWN PC" confirmLabel="CONFIRM SHUT DOWN" testid="sys-shutdown" onConfirm={async () => { const r = await api.sys.power('shutdown'); toast(r.detail, r.ok ? 'warn' : 'error'); }} />
          <ConfirmButton label="RESTART PC" confirmLabel="CONFIRM RESTART" onConfirm={async () => { const r = await api.sys.power('restart'); toast(r.detail, r.ok ? 'warn' : 'error'); }} />
          <ConfirmButton label={linux ? 'RESTART GRAYGUSE' : 'EXIT GRAYGUSE'} confirmLabel={linux ? 'CONFIRM RESTART' : 'CONFIRM EXIT'} testid="exit-grayguse" onConfirm={() => void api.sys.quit()} />
        </div>
        {linux && <><span>Date &amp; time</span><div className="c-grey">AUTOMATIC (NETWORK TIME) · {Intl.DateTimeFormat().resolvedOptions().timeZone}</div></>}
        {!linux && [['Screen timeout', '5 min'], ['Keyboard backlight', 'OFF'], ['Date & time', 'AUTO (GPS/NTP)'], ['Power profile', 'BALANCED']].map(([k, v]) => (
          <span key={k} style={{ display: 'contents' }}><span>{k} <span className="star">*</span></span><div><button className="btn" disabled>{v}</button></div></span>
        ))}
      </div>
      {!linux && <p className="c-grey small"><span className="star">*</span> Linux placeholder – controlled by the Linux build; not available on the Windows testbench.</p>}
    </div>
  );

  const display = (
    <div className="main-body" data-testid="sys-display">
      <h1><IconPerson />Colour scheme</h1>
      <p className="c-grey small">Changes the white areas only (status bar, side and bottom panels). The main screen and messages keep their colours. Saved for your user and restored when you sign in.</p>
      <div className="row" style={{ alignItems: 'flex-start', gap: '2.4rem' }}>
        <ColourWheel label="BACKGROUND" value={bg} onChange={setBg} testid="cw-bg" />
        <ColourWheel label="TEXT / ACCENT" value={fg} onChange={setFg} testid="cw-fg" />
        <div style={{ display: 'grid', gap: '0.8rem' }}>
          <div className="preview-panels"><div style={{ background: bg, color: fg }}>Aa 0123</div><div style={{ background: fg, color: bg }}>BACK</div></div>
          <div data-testid="cw-ratio" className={ok ? 'c-green' : 'c-red'}>CONTRAST {ratio.toFixed(1)} : 1 {ok ? '– OK' : `– TOO LOW (MIN ${MIN_CONTRAST} : 1)`}</div>
          <div className="row">
            <input className="field" style={{ width: '20rem' }} placeholder="Scheme name" value={schemeName} onChange={(e) => setSchemeName(e.target.value)} data-testid="scheme-name" />
            <button className="btn sel" disabled={!ok || !schemeName.trim()} data-testid="scheme-save"
              onClick={() => { const s: Scheme = { id: uid(), name: schemeName.trim(), bg, fg }; void savePrefs([...schemes, s], s.id); setSchemeName(''); toast(`SCHEME SAVED: ${s.name}`); }}>SAVE & APPLY</button>
            <button className="btn" onClick={() => void savePrefs(schemes, null)} data-testid="scheme-default">DEFAULT</button>
          </div>
        </div>
      </div>
    </div>
  );

  const units = (
    <div className="main-body" data-testid="sys-units">
      <h1><IconPerson />Units</h1>
      <div className="row">
        {(['metric', 'imperial'] as const).map((u) => <button key={u} className={`btn${settings.units === u ? ' sel' : ''}`} onClick={() => void saveSettings({ units: u })} data-testid={`units-${u}`}>{u.toUpperCase()}</button>)}
      </div>
      <p>{settings.units === 'imperial' ? 'Miles, feet, mph, °F.' : 'Kilometres, metres, km/h, °C.'} UAV Cockpit has its own unit setting; air pressure is always hPa.</p>
    </div>
  );

  const keys = (
    <div className="main-body" data-testid="sys-keys">
      <h1><IconPerson />User-defined key</h1>
      <p>F9 is the only programmable key. F10 is sign out (hold 3 s: zeroise).</p>
      {([1] as const).map((slot) => (
        <label key={slot} style={{ display: 'block', marginBottom: '0.8rem', maxWidth: '50rem' }}>
          F9 – USER KEY
          <select className="field" value={encode(settings.userKeys[slot])} onChange={(e) => void saveSettings({ userKeys: { ...settings.userKeys, [slot]: decode(e.target.value) } })} data-testid={`userkey-${slot}`}>
            <option value="none">Unassigned</option>
            <option value="toggle-night">Toggle Night</option>
            <option value="toggle-quiet">Toggle Quiet</option>
            {APPS.map((a) => <option key={a.id} value={`open-app:${a.id}`}>Open {a.title}</option>)}
          </select>
        </label>
      ))}
    </div>
  );

  const createUser = async () => {
    if (nu.p !== nu.p2) return toast('PASSWORDS DO NOT MATCH', 'warn');
    if (nu.k !== nu.k2) return toast('ENCRYPTION KEYS DO NOT MATCH', 'warn');
    const r = await api.users.create(nu.u, nu.p, nu.k, nu.admin);
    if (r.ok) { setNu({ u: '', p: '', p2: '', k: '', k2: '', admin: '' }); setUserList(await api.users.list()); toast('USER CREATED'); }
    else toast(r.error, 'warn');
  };
  const usersView = isAdmin ? (
    <div className="main-body" data-testid="sys-users">
      <h1><IconPerson />Users</h1>
      <p>{userList.map((u) => `User ${u.number}${u.rights.includes('*') ? ' (admin)' : ''}`).join(' · ')}</p>
      <h3>Shared contacts</h3>
      {sharedOk ? <p className="c-green">SET UP – every user opens contacts with their own encryption key.</p> : (
        <div className="row">
          <input className="field" type="password" style={{ width: '30rem' }} placeholder="Your encryption key" value={initKey} onChange={(e) => setInitKey(e.target.value)} data-testid="shared-init-key" />
          <button className="btn sel" data-testid="shared-init" onClick={async () => { const r = await api.shared.initContacts(initKey); setInitKey(''); if (r.ok) { setSharedOk(true); toast('SHARED CONTACTS SET UP'); } else toast(r.error ?? 'FAILED', 'warn'); }}>SET UP</button>
        </div>
      )}
      <h3>Create user ({userList.length}/{MAX_USERS})</h3>
      <div className="sys-grid">
        {([['u', 'Username', 'text'], ['p', 'Password', 'password'], ['p2', 'Confirm password', 'password'], ['k', 'Encryption key', 'password'], ['k2', 'Confirm encryption key', 'password'], ['admin', 'YOUR encryption key (grants contacts access)', 'password']] as const).map(([k, l, t]) => (
          <span key={k} style={{ display: 'contents' }}><span>{l}</span><input className="field" type={t} value={nu[k]} onChange={(e) => setNu({ ...nu, [k]: e.target.value })} data-testid={`nu-${k}`} autoComplete="off" /></span>
        ))}
        <span /><div><button className="btn sel" onClick={() => void createUser()} disabled={userList.length >= MAX_USERS} data-testid="nu-create">CREATE USER</button></div>
      </div>
      <p className="c-grey small">New users cannot create users. Usernames and passwords are never shown or stored in plain text.</p>
    </div>
  ) : (
    <div className="main-body"><h1><IconPerson />Users</h1><p>Only the administrator can manage users.</p></div>
  );

  const infoView = (
    <div className="main-body" data-testid="sys-info">
      <h1><IconPerson />System information</h1>
      {info && (
        <div className="sys-grid">
          <span>GrayGuse</span><b data-testid="sys-edition">{linux ? `F-TERMINAL 1515 ${info.version} – Milestone 2 (Field Tested)` : /beta/.test(info.version) ? `Windows Test Environment ${info.version} – not for field operations` : info.version}</b>
          <span>Operating system</span><b>{info.platform} {info.osRelease}</b>
          <span>Processor</span><b>{info.cpu} · {info.cores} threads</b>
          <span>Memory</span><b>{gb(info.ramFree)} free of {gb(info.ramTotal)}</b>
          <span>Uptime</span><b>{Math.floor(info.uptimeSec / 3600)} h {Math.floor((info.uptimeSec % 3600) / 60)} min</b>
          {info.disks.map((d) => <span key={d.path} style={{ display: 'contents' }}><span>{d.label}</span><b>{gb(d.free)} free of {gb(d.total)} · {d.path}</b></span>)}
        </div>
      )}
      {adapters && (
        <><h3>Hardware adapters</h3><ul style={{ fontWeight: 600 }}>
          <li>System status: {adapters.status}</li><li>UAV: {adapters.uav}</li><li>Radio: {adapters.radio}</li><li>Satellite / GNSS: {adapters.sat}</li>
        </ul></>
      )}
    </div>
  );

  const sections: Array<[Section, string]> = [['system', 'System'], ['display', 'Colour scheme'], ['units', 'Units'], ['keys', 'F9 key'], ['users', 'Users'], ['companions', 'Companion devices'], ...(isAdmin ? [['maint', 'Maintenance'] as [Section, string]] : []), ['info', 'System info']];
  return (
    <AppFrame
      slots={slots} title="SysFunc Admin" icon={<IconPerson />}
      main={section === 'system' ? system : section === 'display' ? display : section === 'units' ? units : section === 'keys' ? keys : section === 'users' ? usersView : section === 'companions' ? <CompanionDevices active={active} /> : section === 'maint' && isAdmin ? <Maintenance active={active} /> : infoView}
      side={<>
        <h3>Settings</h3>
        <div className="conn-list">
          {sections.map(([id, label]) => <button key={id} className={`btn dark${section === id ? ' sel' : ''}`} onClick={() => setSection(id)} data-testid={`sys-sec-${id}`}>{label}</button>)}
        </div>
        {section === 'display' && (
          <><h3>Saved schemes</h3>
            <div className="saved-list" data-testid="scheme-list">
              <div className="saved-item"><button className="linkish" onClick={() => void savePrefs(schemes, null)}><span className="scheme-sw"><i style={{ background: '#fff' }} /><i style={{ background: '#000' }} /></span> GrayGuse default{activeScheme === null ? ' ◆' : ''}</button></div>
              {schemes.map((s) => (
                <div key={s.id} className="saved-item">
                  <button className="linkish" onClick={() => { setBg(s.bg); setFg(s.fg); void savePrefs(schemes, s.id); }}><span className="scheme-sw"><i style={{ background: s.bg }} /><i style={{ background: s.fg }} /></span> {s.name}{activeScheme === s.id ? ' ◆' : ''}</button>
                  <ConfirmButton className="btn ghost" label="✕" confirmLabel="?" onConfirm={() => void savePrefs(schemes.filter((x) => x.id !== s.id), activeScheme === s.id ? null : activeScheme)} />
                </div>
              ))}
            </div></>
        )}
      </>}
      bottom={<div>F1 Quiet · F2 Night · F3 isolate PC · F4 PTT · F5 UAV · F6 Maps · F7 Lookup · F8 Office · F9 user key · F10 sign out (hold 3 s: zeroise)</div>}
    />
  );
}
