/**
 * Built-in file browser: 5-across "windows" (file-type logo with the file name beneath).
 * Navigation is limited to GRAYGUSE PC and (optionally) removable drives.
 */
import { useCallback, useEffect, useState } from 'react';
import type { FsEntry, FsRoot } from '../../core/ggpc';
import { api } from '../api';
import { fileUrl, useUi } from '../store';
import { IconBack, IconDrive, IconFile, IconFolder, IconSearch } from './icons';

export interface FileBrowserProps {
  /** Starting folder (absolute). Defaults to GRAYGUSE PC. */
  start?: string;
  /** Do not allow navigating above this folder. */
  lockTo?: string;
  /** Offer removable drives as extra roots. */
  allowDrives?: boolean;
  /** Only show files matching this filter (folders always shown). */
  filter?: (e: FsEntry) => boolean;
  onOpen: (e: FsEntry) => void;
  /** Multi-select mode: clicking files toggles selection. */
  pick?: { label: string; onPick: (files: FsEntry[]) => void; testid?: string; more?: { label: string; onPick: (files: FsEntry[]) => void; testid: string }[] };
  refreshKey?: number;
  testid?: string;
}

const isUnder = (p: string, root: string) => p === root || p.startsWith(root.replace(/[\\/]+$/, '') + (root.includes('\\') ? '\\' : '/'));
const parentOf = (p: string) => p.replace(/[\\/]+$/, '').replace(/[\\/][^\\/]*$/, '') || p;

export function Tile({ e, selected, onClick }: { e: FsEntry; selected?: boolean; onClick: () => void }) {
  const img = e.kind === 'image' && e.size < 25 * 1024 * 1024;
  return (
    <button className={`tile${selected ? ' sel' : ''}`} onClick={onClick} title={e.name} data-testid={`tile-${e.name}`}>
      <span className="tile-icon">
        {e.kind === 'dir' ? <IconFolder /> : img ? <img src={fileUrl(e.path)} alt="" loading="lazy" draggable={false} /> : <IconFile label={e.ext.toUpperCase() || 'FILE'} />}
      </span>
      <span className="tile-name">{e.name}</span>
    </button>
  );
}

export function FileBrowser({ start, lockTo, allowDrives, filter, onOpen, pick, refreshKey, testid }: FileBrowserProps) {
  const pcRoot = useUi((s) => s.pcRoot);
  const base = lockTo ?? start ?? pcRoot;
  const [dir, setDir] = useState(start ?? base);
  const [entries, setEntries] = useState<FsEntry[]>([]);
  const [roots, setRoots] = useState<FsRoot[]>([]);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FsEntry[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());

  const load = useCallback(async (d: string) => {
    try { setEntries(await api.fs.list(d)); setError(''); }
    catch (e) { setEntries([]); setError(String(e).includes('ENOENT') ? 'FOLDER NOT FOUND' : 'LOCATION UNAVAILABLE'); }
  }, []);
  useEffect(() => { void load(dir); }, [dir, load, refreshKey]);
  const [rootsTick, setRootsTick] = useState(0);
  const [canEject, setCanEject] = useState(false);
  useEffect(() => { if (allowDrives) void api.fs.roots().then(setRoots); }, [allowDrives, refreshKey, rootsTick]);
  useEffect(() => {
    if (!allowDrives) return;
    void api.sys.platform().then((p) => setCanEject(p.kind === 'linux-terminal')).catch(() => setCanEject(false));
    return api.fs.onRemovableChanged(() => setRootsTick((t) => t + 1));
  }, [allowDrives]);

  const runSearch = async () => {
    if (!query.trim()) { setResults(null); return; }
    setResults(await api.fs.search(query, lockTo ?? undefined));
  };

  const shown = (results ?? entries).filter((e) => e.kind === 'dir' ? !results : !filter || filter(e));
  const click = (e: FsEntry) => {
    if (e.kind === 'dir') { setResults(null); setDir(e.path); return; }
    if (pick) { const n = new Set(sel); n.has(e.path) ? n.delete(e.path) : n.add(e.path); setSel(n); return; }
    onOpen(e);
  };
  const currentRoot = roots.find((r) => isUnder(dir, r.path));
  const canUp = !results && dir !== (lockTo ?? currentRoot?.path ?? pcRoot) && isUnder(parentOf(dir), lockTo ?? currentRoot?.path ?? pcRoot);
  const rel = dir.slice((currentRoot?.path ?? lockTo ?? pcRoot).length).replace(/^[\\/]+/, '');

  return (
    <div className="fb" data-testid={testid ?? 'filebrowser'}>
      <div className="fb-bar">
        <button className="btn ghost" disabled={!canUp} onClick={() => setDir(parentOf(dir))} data-testid="fb-up"><IconBack className="ib" />UP</button>
        {allowDrives && roots.length > 1 && (
          <select className="field fb-root" value={currentRoot?.path ?? ''} onChange={(e) => { setResults(null); setDir(e.target.value); }} data-testid="fb-root">
            {roots.map((r) => <option key={r.id} value={r.path}>{r.label}</option>)}
          </select>
        )}
        {canEject && currentRoot?.removable && (
          <button className="btn ghost" data-testid="fb-eject" onClick={() => void api.fs.eject(currentRoot.path).then((r) => {
            setError(r.ok ? '' : r.detail);
            if (r.ok) { useUi.getState().toast(`${currentRoot.label}: ${r.detail}`, 'info'); setDir(pcRoot); setRootsTick((t) => t + 1); }
          })}>EJECT</button>
        )}
        <span className="fb-path">{results ? `SEARCH: ${query}` : `${currentRoot?.label ?? (lockTo ? lockTo.split(/[\\/]/).pop() : 'GRAYGUSE PC')}${rel ? ' › ' + rel.split(/[\\/]/).join(' › ') : ''}`}</span>
        <span className="fb-search">
          <input className="field" placeholder="Search names" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void runSearch(); }} data-testid="fb-search" />
          <button className="btn ghost" onClick={() => void runSearch()} aria-label="Search"><IconSearch className="ib" /></button>
        </span>
      </div>
      {error && <div className="msg-err">{error}</div>}
      <div className="fb-grid">
        {shown.map((e) => <Tile key={e.path} e={e} selected={sel.has(e.path)} onClick={() => click(e)} />)}
        {!shown.length && !error && <div className="fb-empty">{results ? 'NO MATCHES' : 'EMPTY FOLDER'}</div>}
      </div>
      {pick && (
        <div className="fb-pick">
          <span>{sel.size} SELECTED</span>
          {[{ label: pick.label, onPick: pick.onPick, testid: pick.testid ?? 'fb-pick' }, ...(pick.more ?? [])].map((a) => (
            <button key={a.testid} className="btn sel" disabled={!sel.size} data-testid={a.testid}
              onClick={() => { a.onPick([...entries, ...(results ?? [])].filter((e) => sel.has(e.path))); setSel(new Set()); }}>{a.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export { IconDrive };
