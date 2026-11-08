/** Boot splash, first-run provisioning, sign-in and fault screens (red theme). */
import { useEffect, useRef, useState } from 'react';
import { Logo } from '../components/Logo';
import { api } from '../api';
import { useUi } from '../store';
import { playTone } from '../tones';
import { loadTimers } from '../officeTimers';
import { applyScheme } from '../scheme';

export function Boot() {
  return (
    <div className="red-screen boot" data-testid="boot">
      <Logo className="logo-top" />
    </div>
  );
}

export function SignIn() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [terminating, setTerminating] = useState(false);
  const userRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  useEffect(() => { userRef.current?.focus(); }, []);

  const submit = async () => {
    if (busy || terminating) return;
    if (!username) { userRef.current?.focus(); return; }
    setBusy(true);
    const r = await api.auth.signIn(username, password);
    setBusy(false);
    setPassword('');
    if (r.ok) {
      setUsername('');
      const s = useUi.getState();
      s.resetSession();
      const adapters = await api.sys.adapters();
      s.set({ session: r.session, settings: await api.settings.get(), pcRoot: adapters.pcRoot });
      await loadTimers();
      const pr = await api.prefs.get();
      applyScheme(pr.schemes.find((x) => x.id === pr.active) ?? null);
      s.set({ screen: 'shell' });
      // Administrator: drive assignment once after installation, then the shared contacts key once.
      if (r.session.rights.includes('*')) {
        if ((await api.drives.state()).needed) s.set({ dialog: 'drives' });
        else if (!(await api.shared.status()).contacts) s.set({ dialog: 'contacts-setup' });
      }
      return;
    }
    playTone('error');
    if (r.terminate) {
      setTerminating(true);
      setMsg([r.error, 'NO ATTEMPTS REMAINING', 'ACCESS DENIED – GRAYGUSE TERMINATING']);
      return;
    }
    setMsg([r.error, `${r.attemptsRemaining} ATTEMPT${r.attemptsRemaining === 1 ? '' : 'S'} REMAINING`]);
    if (r.error === 'USER NOT FOUND') { setUsername(''); userRef.current?.focus(); } else passRef.current?.focus();
  };

  return (
    <div className="red-screen" data-testid="signin">
      <Logo className="logo-top" />
      <form className="signin-form" onSubmit={(e) => { e.preventDefault(); void submit(); }} autoComplete="off">
        <label htmlFor="gg-user">Username</label>
        <input id="gg-user" ref={userRef} value={username} onChange={(e) => setUsername(e.target.value)} disabled={terminating}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); passRef.current?.focus(); } }}
          spellCheck={false} autoCapitalize="off" autoComplete="off" data-testid="username" />
        <label htmlFor="gg-pass">Password</label>
        <input id="gg-pass" ref={passRef} type="password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={terminating}
          autoComplete="off" data-testid="password" />
        <button type="submit" hidden />
      </form>
      <div className="signin-msg" role="alert" data-testid="signin-msg">{msg.map((m) => <div key={m}>{m}</div>)}</div>
    </div>
  );
}

export function Provision({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ u: '', p: '', p2: '', k: '', k2: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    if (f.p !== f.p2) return setMsg('PASSWORDS DO NOT MATCH');
    if (f.k !== f.k2) return setMsg('ENCRYPTION KEYS DO NOT MATCH');
    setBusy(true);
    const r = await api.auth.provision(f.u, f.p, f.k);
    setBusy(false);
    if (r.ok) { setF({ u: '', p: '', p2: '', k: '', k2: '' }); onDone(); } else { playTone('error'); setMsg(r.error); }
  };
  return (
    <div className="red-screen" data-testid="provision">
      <Logo className="logo-top" />
      <div style={{ fontSize: '2.6rem', marginTop: '3vh' }}>INITIAL PROVISIONING – USER 1 (ALL RIGHTS)</div>
      <form className="prov-form" onSubmit={(e) => { e.preventDefault(); void submit(); }} autoComplete="off">
        <label>Username</label><input value={f.u} onChange={set('u')} data-testid="prov-username" spellCheck={false} autoFocus />
        <label>Password</label><input type="password" value={f.p} onChange={set('p')} data-testid="prov-password" />
        <label>Confirm password</label><input type="password" value={f.p2} onChange={set('p2')} data-testid="prov-password2" />
        <label>Encryption key</label><input type="password" value={f.k} onChange={set('k')} data-testid="prov-key" />
        <label>Confirm encryption key</label><input type="password" value={f.k2} onChange={set('k2')} data-testid="prov-key2" />
        <span /><div><button className="red-btn" type="submit" disabled={busy} data-testid="prov-submit">{busy ? 'WORKING…' : 'CREATE USER 1'}</button></div>
      </form>
      <div className="prov-note">{msg && <div style={{ fontSize: '2rem', marginBottom: '1rem' }} role="alert" data-testid="prov-msg">{msg}</div>}
        Shown only once, when no user database exists. Passwords and encryption keys are never stored in plaintext.
        The encryption key protects this user's sensitive data and cannot be recovered if lost.</div>
    </div>
  );
}

export function Corrupt() {
  return (
    <div className="red-screen boot" data-testid="corrupt">
      <Logo className="logo-top" />
      <div style={{ fontSize: '2.6rem', marginTop: '4vh', textAlign: 'center' }}>USER DATABASE DAMAGED – SIGN-IN DISABLED<br />RETURN TERMINAL VIA OPSEC SYSTEMS</div>
    </div>
  );
}
