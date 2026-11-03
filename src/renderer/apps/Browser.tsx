/**
 * Internet Browser: up to 10 tabs in a private, in-memory session. No history is kept; CLOSE BROWSER wipes
 * cookies/cache. Insecure (http) pages are flagged. Camera, microphone, location and pop-ups are blocked.
 * KILL ALL CONNECTIONS = F3 (PC isolation toggle).
 */
import { createElement, useEffect, useRef, useState } from 'react';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconGlobe } from '../components/icons';
import { api } from '../api';
import { useUi } from '../store';
import { toggleComsKill } from '../fkeyDispatch';
import { MAX_TABS, SEARCH_URL, hostOf, isInsecure, toUrl } from '../../core/browserUrl';
import type { BrowserDownload } from '../../core/ipcContract';

interface WebviewEl extends HTMLElement {
  loadURL(url: string): Promise<void>; reload(): void; stop(): void; goBack(): void; goForward(): void;
  canGoBack(): boolean; canGoForward(): boolean; getURL(): string;
}
interface Tab { id: number; src: string | null; url: string; title: string; loading: boolean; error: string; back: boolean; fwd: boolean }

let nextId = 1;
const newTab = (src: string | null = null): Tab => ({ id: nextId++, src, url: src ?? '', title: src ? hostOf(src) : 'New tab', loading: !!src, error: '', back: false, fwd: false });
const fmtBytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function WebTab({ tab, active, onPatch, refFn }: { tab: Tab; active: boolean; onPatch: (p: Partial<Tab>) => void; refFn: (el: WebviewEl | null) => void }) {
  const el = useRef<WebviewEl | null>(null);
  const patch = useRef(onPatch); patch.current = onPatch;
  useEffect(() => {
    const w = el.current; if (!w) return;
    const nav = () => { try { patch.current({ url: w.getURL(), back: w.canGoBack(), fwd: w.canGoForward() }); } catch { /* not ready */ } };
    const on: [string, (e: Event & Record<string, unknown>) => void][] = [
      ['did-start-loading', () => patch.current({ loading: true, error: '' })],
      ['did-stop-loading', () => { patch.current({ loading: false }); nav(); }],
      ['page-title-updated', (e) => patch.current({ title: String(e.title || '') })],
      ['did-navigate', nav],
      ['did-navigate-in-page', (e) => { if (e.isMainFrame) nav(); }],
      ['did-fail-load', (e) => {
        if (!e.isMainFrame || e.errorCode === -3) return; // -3 = aborted (new navigation)
        const killed = useUi.getState().comsKilled;
        patch.current({ loading: false, error: killed ? 'BLOCKED – COMS KILLED (F3)' : `PAGE FAILED TO LOAD: ${String(e.errorDescription || e.errorCode)}`, url: String(e.validatedURL || '') });
      }],
    ];
    for (const [n, f] of on) w.addEventListener(n, f as EventListener);
    return () => { for (const [n, f] of on) w.removeEventListener(n, f as EventListener); };
  }, []);
  return createElement('webview', {
    ref: (x: WebviewEl | null) => { el.current = x; refFn(x); },
    src: tab.src!, partition: 'gg-browser', className: `wv${active ? ' on' : ''}`, 'data-testid': active ? 'wv-active' : 'wv',
    webpreferences: 'contextIsolation=yes, sandbox=yes, nodeIntegration=no',
    // Lets window.open reach the main-process handler, which always denies it: link clicks asking for a
    // new tab open a GrayGuse tab; scripted pop-ups are blocked.
    allowpopups: 'true',
  });
}

export function Browser({ slots }: AppProps) {
  const [tabs, setTabs] = useState<Tab[]>(() => [newTab()]);
  const [cur, setCur] = useState(tabs[0].id);
  const [addr, setAddr] = useState('');
  const [downloads, setDownloads] = useState<BrowserDownload[]>([]);
  const views = useRef(new Map<number, WebviewEl>());
  const killed = useUi((s) => s.comsKilled);
  const toast = useUi.getState().toast;
  const tab = tabs.find((t) => t.id === cur) ?? tabs[0];

  const patchTab = (id: number, p: Partial<Tab>) => setTabs((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));
  useEffect(() => { setAddr(tab?.url ?? ''); }, [cur, tab?.url]);

  const tabsRef = useRef(tabs); tabsRef.current = tabs;
  const openTab = (url: string | null, focus = true) => {
    if (tabsRef.current.length >= MAX_TABS) { toast(`TAB LIMIT REACHED (${MAX_TABS}) – CLOSE A TAB FIRST`, 'warn'); return; }
    const made = newTab(url);
    tabsRef.current = [...tabsRef.current, made];
    setTabs(tabsRef.current);
    if (focus) setCur(made.id);
  };
  const closeTab = (id: number) => {
    views.current.delete(id);
    const ts = tabsRef.current, i = ts.findIndex((t) => t.id === id);
    const rest = ts.filter((t) => t.id !== id);
    const out = rest.length ? rest : [newTab()];
    tabsRef.current = out; setTabs(out);
    if (id === cur || !rest.length) setCur(out[Math.min(Math.max(0, i - 1), out.length - 1)].id);
  };
  const go = (input: string) => {
    if (killed) { toast('COMS KILLED (F3) – BROWSER OFFLINE', 'warn'); return; }
    const url = toUrl(input);
    if (!url) { toast('ADDRESS NOT ALLOWED – ONLY http:// AND https:// PAGES', 'warn'); return; }
    const w = views.current.get(tab.id);
    if (tab.src && w) { patchTab(tab.id, { url, error: '' }); void w.loadURL(url).catch(() => {}); }
    else patchTab(tab.id, { src: url, url, title: hostOf(url), loading: true, error: '' });
  };
  const closeBrowser = async () => {
    views.current.clear();
    const t = newTab(); setTabs([t]); setCur(t.id); setAddr('');
    await api.browser.clear();
    toast('BROWSER CLOSED – COOKIES, CACHE AND SESSION DATA CLEARED', 'info');
  };

  useEffect(() => api.browser.onEvent((e) => {
    if (e.type === 'newtab') openTab(e.url);
    else if (e.type === 'popup-blocked') toast(`POP-UP BLOCKED: ${hostOf(e.url) || 'page'}`, 'warn');
    else if (e.type === 'download') {
      setDownloads((ds) => [e.d, ...ds.filter((d) => d.id !== e.d.id)].slice(0, 20));
      if (e.d.state === 'completed') toast(`DOWNLOADED: downloads › ${e.d.name}`, 'info', 5000);
      else if (e.d.state !== 'progressing') toast(`DOWNLOAD ${e.d.state.toUpperCase()}: ${e.d.name}`, 'warn');
    }
  }), []);
  // F3: stop everything that is loading.
  useEffect(() => { if (killed) for (const w of views.current.values()) { try { w.stop(); } catch { /* not ready */ } } }, [killed]);

  const w = views.current.get(tab.id);
  const insecure = !!tab.src && isInsecure(tab.url);
  const main = (
    <div className="br" data-testid="browser">
      <div className="br-tabs" role="tablist">
        {tabs.map((t) => (
          <div key={t.id} className={`br-tab${t.id === tab.id ? ' sel' : ''}${isInsecure(t.url) ? ' insecure' : ''}`} role="tab" aria-selected={t.id === tab.id}>
            <button className="br-tab-t" onClick={() => setCur(t.id)} title={t.url} data-testid="br-tab">{t.loading ? '… ' : ''}{t.title || hostOf(t.url) || 'New tab'}</button>
            <button className="br-tab-x" onClick={() => closeTab(t.id)} aria-label="Close tab" data-testid="br-tab-close">✕</button>
          </div>
        ))}
        <button className="btn ghost br-new" disabled={tabs.length >= MAX_TABS} onClick={() => openTab(null)} data-testid="br-newtab">+ TAB</button>
      </div>
      <div className="br-bar">
        <button className="btn dark" disabled={!tab.back || killed} onClick={() => w?.goBack()} aria-label="Back">◀</button>
        <button className="btn dark" disabled={!tab.fwd || killed} onClick={() => w?.goForward()} aria-label="Forward">▶</button>
        <button className="btn dark" disabled={!tab.src || killed} onClick={() => (tab.loading ? w?.stop() : w?.reload())} data-testid="br-reload">{tab.loading ? 'STOP' : 'RELOAD'}</button>
        <span className={`br-lock${insecure ? ' bad' : ''}`} data-testid="br-lock">{!tab.src ? '' : insecure ? 'NOT SECURE' : 'HTTPS'}</span>
        <input className="field br-addr" value={addr} placeholder="Search DuckDuckGo Lite or type an address" spellCheck={false}
          onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(addr); }} onFocus={(e) => e.currentTarget.select()} data-testid="br-addr" />
        <button className="btn sel" onClick={() => go(addr)} disabled={killed} data-testid="br-go">GO</button>
      </div>
      {insecure && <div className="br-warn" data-testid="br-insecure">⚠ NOT SECURE – this page uses http:// (unencrypted). Do not enter passwords or sensitive information.</div>}
      {tab.error && <div className="msg-err" data-testid="br-error">{tab.error}</div>}
      <div className="br-view">
        {tabs.filter((t) => t.src).map((t) => (
          <WebTab key={t.id} tab={t} active={t.id === tab.id} onPatch={(p) => patchTab(t.id, p)}
            refFn={(x) => { if (x) views.current.set(t.id, x); else views.current.delete(t.id); }} />
        ))}
        {!tab.src && (
          <div className="br-start" data-testid="br-start">
            <IconGlobe />
            <h2>Private browsing</h2>
            <p>Type a search or an address above. Searches go to DuckDuckGo Lite – a text-only, tracker-free engine.</p>
            <p className="small">No history is kept. Cookies and cache live in memory only and are wiped by CLOSE BROWSER, sign-out and restart.</p>
          </div>
        )}
        {killed && <div className="br-killed" data-testid="br-killed">COMS KILLED (F3)<span>PC ISOLATED – ALL BROWSER CONNECTIONS BLOCKED</span></div>}
      </div>
    </div>
  );

  const side = (
    <>
      <h3>Tabs · {tabs.length}/{MAX_TABS}</h3>
      <ul className="br-list">
        {tabs.map((t) => (
          <li key={t.id} className={t.id === tab.id ? 'sel' : ''}>
            <button className="linkish" onClick={() => setCur(t.id)}>{t.title || 'New tab'}</button>
            <button className="btn ghost" onClick={() => closeTab(t.id)} aria-label="Close tab">✕</button>
          </li>
        ))}
      </ul>
      <h3>Connections</h3>
      <button className={`btn ${killed ? 'dark' : 'sel'}`} onClick={() => void toggleComsKill()} data-testid="br-kill">{killed ? 'RESTORE CONNECTIONS (F3)' : 'KILL ALL CONNECTIONS (F3)'}</button>
      <button className="btn dark" style={{ marginTop: '0.5rem' }} onClick={() => void closeBrowser()} data-testid="br-close">CLOSE BROWSER</button>
      <h3>Blocked</h3>
      <p className="small">Camera · Microphone · Location · Notifications · Pop-ups · Local files</p>
      <h3>Downloads</h3>
      {!downloads.length ? <p className="small">None this session. Files save to GRAYGUSE PC › downloads.</p> : (
        <ul className="br-list" data-testid="br-downloads">
          {downloads.map((d) => (
            <li key={d.id}><span>{d.name}</span><span className="small">{d.state === 'progressing' ? (d.total ? `${Math.round((d.received / d.total) * 100)}%` : fmtBytes(d.received)) : d.state === 'completed' ? fmtBytes(d.received) : d.state.toUpperCase()}</span></li>
          ))}
        </ul>
      )}
    </>
  );
  const bottom = (
    <div>{tab.src ? `${hostOf(tab.url)} · ` : ''}Private session · Search: DuckDuckGo Lite ({hostOf(SEARCH_URL)}) · Downloads → GRAYGUSE PC › downloads · Camera/mic/location/pop-ups blocked · F3 kills all connections.</div>
  );
  return <AppFrame slots={slots} title="Internet Browser" icon={<IconGlobe />} main={main} side={side} bottom={bottom} />;
}
