/**
 * Preview image with annotations: wheel zoom (about the cursor), drag to pan, click = dot + label,
 * Shift+click chains dots with lines (releasing Shift ends the chain), right-click names/deletes.
 * Annotations are kept beside the photo as NAME.ggann.json; EXPORT draws them onto a copy in photos › edited.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { joinPath, pcPath, useUi } from '../../store';
import { GG, type FsEntry } from '../../../core/ggpc';
import { safeFileName } from '../../../core/notes';
import {
  addPoint, connect, emptyAnn, hitTest, removeLine, removePoint, rename, sanitiseAnn, sidecarName, zoomAt, type Annotations,
} from '../../../core/annotations';
import { imageUrlFor } from '../../components/Viewers';

let seq = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const sidecarPath = (e: FsEntry) => joinPath(e.path.replace(/[\\/][^\\/]*$/, ''), sidecarName(e.name));

function drawMarks(ctx: CanvasRenderingContext2D, a: Annotations, k: number) {
  const pt = new Map(a.points.map((p) => [p.id, p]));
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.font = `bold ${Math.round(15 * k)}px "Natural Mono", monospace`;
  for (const l of a.lines) {
    const A = pt.get(l.a), B = pt.get(l.b); if (!A || !B) continue;
    ctx.strokeStyle = '#000'; ctx.lineWidth = 5 * k; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 2.5 * k; ctx.stroke();
    if (l.label) label(ctx, l.label, (A.x + B.x) / 2, (A.y + B.y) / 2 - 8 * k, k, '#ffd400');
  }
  for (const p of a.points) {
    ctx.fillStyle = '#ff2a2a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2 * k;
    ctx.beginPath(); ctx.arc(p.x, p.y, 5 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (p.label) label(ctx, p.label, p.x + 9 * k, p.y - 9 * k, k, '#fff');
  }
}
function label(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, k: number, fill: string) {
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4 * k; ctx.strokeText(t, x, y); ctx.fillStyle = fill; ctx.fillText(t, x, y);
}

interface Menu { kind: 'point' | 'line'; id: string; x: number; y: number; text: string }

export function useAnnotator(entry: FsEntry) {
  const [src, setSrc] = useState<{ url: string; note: string } | null>(null);
  const [err, setErr] = useState('');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState({ s: 1, tx: 0, ty: 0 });
  const [ann, setAnn] = useState<Annotations>(() => emptyAnn(entry.name));
  const [dirty, setDirty] = useState(false);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [chainOn, setChainOn] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const chain = useRef<string | null>(null);
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const viewRef = useRef(view); viewRef.current = view;

  useEffect(() => {
    let r: { url: string; revoke: boolean } | null = null;
    setSrc(null); setSize(null); setErr(''); setDirty(false); setMenu(null); chain.current = null;
    imageUrlFor(entry).then((x) => { r = x; setSrc(x); }).catch((e) => setErr(String((e as Error).message ?? e)));
    setAnn(emptyAnn(entry.name));
    void api.fs.readText(sidecarPath(entry)).then((t) => { if (t) { try { setAnn(sanitiseAnn(JSON.parse(t), entry.name)); } catch { /* corrupt sidecar: start empty */ } } }).catch(() => {});
    return () => { if (r?.revoke) URL.revokeObjectURL(r.url); };
  }, [entry]);

  const fit = useCallback(() => {
    const el = stage.current; if (!el || !size) return;
    const W = el.clientWidth, H = el.clientHeight;
    const s = Math.min(W / size.w, H / size.h) * 0.96;
    setView({ s, tx: (W - size.w * s) / 2, ty: (H - size.h * s) / 2 });
  }, [size]);
  useEffect(() => { fit(); }, [fit]);

  // Wheel zoom (non-passive so the page does not scroll).
  useEffect(() => {
    const el = stage.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setView((v) => zoomAt(v, e.clientX - r.left, e.clientY - r.top, Math.pow(1.0015, -e.deltaY)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [src]);

  // Releasing Shift (or leaving the window) ends the line chain at the last click.
  useEffect(() => {
    const end = () => { chain.current = null; setChainOn(false); };
    const up = (e: KeyboardEvent) => { if (e.key === 'Shift') end(); };
    window.addEventListener('keyup', up); window.addEventListener('blur', end);
    return () => { window.removeEventListener('keyup', up); window.removeEventListener('blur', end); };
  }, []);

  // Save the sidecar shortly after each change.
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      api.fs.writeText(sidecarPath(entry), JSON.stringify(ann, null, 1)).then(() => setDirty(false))
        .catch(() => { setDirty(false); useUi.getState().toast('ANNOTATIONS NOT SAVED – PHOTO IS NOT ON GRAYGUSE PC (IMPORT IT FIRST)', 'warn', 5000); });
    }, 400);
    return () => clearTimeout(t);
  }, [ann, dirty, entry]);

  const change = (a: Annotations) => { setAnn(a); setDirty(true); };
  const toImg = (clientX: number, clientY: number) => {
    const r = stage.current!.getBoundingClientRect(), v = viewRef.current;
    return { x: (clientX - r.left - v.tx) / v.s, y: (clientY - r.top - v.ty) / v.s };
  };

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    setMenu(null);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || !e.buttons) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.moved = true;
    setView((v) => ({ ...v, tx: d.tx + e.clientX - d.x, ty: d.ty + e.clientY - d.y }));
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d || d.moved || e.button !== 0 || !size) return;
    const p = toImg(e.clientX, e.clientY);
    if (p.x < 0 || p.y < 0 || p.x > size.w || p.y > size.h) return;
    const hit = hitTest(ann, p.x, p.y, 8 / view.s);
    if (e.shiftKey) {
      if (hit?.kind === 'point') {           // Shift-click an existing dot: join the chain to it
        if (chain.current) change(connect(ann, chain.current, hit.id, uid('l')));
        chain.current = hit.id; setChainOn(true);
        return;
      }
      const r = addPoint(ann, p.x, p.y, uid('p'), uid('l'), chain.current);
      change(r.ann); chain.current = r.pointId; setChainOn(true);
      return;
    }
    chain.current = null; setChainOn(false);
    if (hit?.kind === 'point') return;       // plain click on a dot does not stack another one
    change(addPoint(ann, p.x, p.y, uid('p'), uid('l'), null).ann);
  };
  const onContext = (e: React.MouseEvent) => {
    e.preventDefault();
    const p = toImg(e.clientX, e.clientY);
    const hit = hitTest(ann, p.x, p.y, 9 / view.s);
    if (!hit) { setMenu(null); return; }
    const r = stage.current!.getBoundingClientRect();
    const text = hit.kind === 'point' ? ann.points.find((q) => q.id === hit.id)?.label ?? '' : ann.lines.find((q) => q.id === hit.id)?.label ?? '';
    setMenu({ ...hit, x: Math.min(e.clientX - r.left, r.width - 260), y: Math.min(e.clientY - r.top, r.height - 130), text });
  };
  const saveMenu = () => { if (menu) change(rename(ann, menu.kind, menu.id, menu.text.trim())); setMenu(null); };
  const delMenu = () => { if (menu) change(menu.kind === 'point' ? removePoint(ann, menu.id) : removeLine(ann, menu.id)); setMenu(null); };

  const exportAnnotated = async () => {
    if (!src || !size) return;
    try {
      // Decode from bytes (drawing the <img> directly would taint the canvas: ggfile:// is another origin).
      const bmp = await createImageBitmap(await (await fetch(src.url)).blob());
      const c = new OffscreenCanvas(size.w, size.h);
      const ctx = c.getContext('2d') as unknown as CanvasRenderingContext2D;
      ctx.drawImage(bmp, 0, 0, size.w, size.h);
      bmp.close();
      drawMarks(ctx, ann, Math.max(1, Math.max(size.w, size.h) / 1200));
      const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const out = joinPath(pcPath(GG.photosEdited), `${safeFileName(entry.name.replace(/\.[^.]+$/, ''))}-annotated-${stamp}.jpg`);
      await api.fs.writeBinary(out, new Uint8Array(await blob.arrayBuffer()));
      useUi.getState().toast(`EXPORTED: photos › edited › ${out.split(/[\\/]/).pop()}`, 'info', 5000);
    } catch (e) { useUi.getState().toast(`EXPORT FAILED: ${String((e as Error).message ?? e)}`, 'error'); }
  };

  const k = 1 / view.s;
  const pt = new Map(ann.points.map((p) => [p.id, p]));
  const main = err ? <div className="msg-err">{err}</div> : (
    <div className="ann-stage" ref={stage} data-testid="ann-stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onContextMenu={onContext}>
      {src && (
        <div className="ann-content" style={{ transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.s})`, width: size?.w, height: size?.h }}>
          <img src={src.url} alt={entry.name} draggable={false} data-testid="image-view"
            onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
          {size && (
            <svg className="ann-svg" width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} data-testid="ann-svg">
              {ann.lines.map((l) => {
                const A = pt.get(l.a), B = pt.get(l.b); if (!A || !B) return null;
                return (
                  <g key={l.id} data-testid="ann-line">
                    <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="#000" strokeWidth={5 * k} strokeLinecap="round" />
                    <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="#ffd400" strokeWidth={2.5 * k} strokeLinecap="round" />
                    {l.label && <text x={(A.x + B.x) / 2} y={(A.y + B.y) / 2 - 8 * k} fontSize={15 * k} className="ann-text line">{l.label}</text>}
                  </g>
                );
              })}
              {ann.points.map((p) => (
                <g key={p.id} data-testid="ann-point">
                  <circle cx={p.x} cy={p.y} r={5 * k} fill="#ff2a2a" stroke="#000" strokeWidth={2 * k} />
                  {p.label && <text x={p.x + 9 * k} y={p.y - 9 * k} fontSize={15 * k} className="ann-text">{p.label}</text>}
                </g>
              ))}
            </svg>
          )}
        </div>
      )}
      {menu && (
        <div className="ann-menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} data-testid="ann-menu">
          <div className="small">{menu.kind === 'point' ? 'NAME DOT' : 'NAME LINE'}</div>
          <input className="field" autoFocus value={menu.text} maxLength={60} onChange={(e) => setMenu({ ...menu, text: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') saveMenu(); if (e.key === 'Escape') setMenu(null); }} data-testid="ann-name" />
          <div className="row">
            <button className="btn sel" onClick={saveMenu} data-testid="ann-ok">SAVE</button>
            <button className="btn dark" onClick={delMenu} data-testid="ann-del">DELETE</button>
            <button className="btn ghost" onClick={() => setMenu(null)}>CANCEL</button>
          </div>
        </div>
      )}
    </div>
  );

  const side = (
    <>
      <h3>View</h3>
      <div className="row">
        <button className="btn dark" onClick={fit} data-testid="ann-fit">FIT</button>
        <button className="btn dark" onClick={() => { const el = stage.current!; setView((v) => zoomAt(v, el.clientWidth / 2, el.clientHeight / 2, 1.5)); }}>ZOOM +</button>
        <button className="btn dark" onClick={() => { const el = stage.current!; setView((v) => zoomAt(v, el.clientWidth / 2, el.clientHeight / 2, 1 / 1.5)); }}>ZOOM −</button>
      </div>
      <h3>Marks</h3>
      <p className="small" data-testid="ann-count">{ann.points.length} DOT{ann.points.length === 1 ? '' : 'S'} · {ann.lines.length} LINE{ann.lines.length === 1 ? '' : 'S'}{chainOn ? ' · CHAIN ACTIVE' : ''}</p>
      <ul className="ann-list">
        {ann.points.map((p) => <li key={p.id}>● {p.label || '(unnamed)'}</li>)}
        {ann.lines.map((l) => <li key={l.id}>— {pt.get(l.a)?.label || '?'} → {pt.get(l.b)?.label || '?'}{l.label ? `: ${l.label}` : ''}</li>)}
      </ul>
      <div className="row">
        <button className="btn sel" disabled={!size || (!ann.points.length && !ann.lines.length)} onClick={() => void exportAnnotated()} data-testid="ann-export">EXPORT ANNOTATED</button>
        <button className="btn dark" disabled={!ann.points.length} onClick={() => { if (window.confirm('Remove all dots and lines from this photo?')) change(emptyAnn(entry.name)); }}>CLEAR ALL</button>
      </div>
    </>
  );
  const bottom = (
    <div>{size ? `${size.w}×${size.h} · ${Math.round(view.s * 100)}% · ` : ''}{src?.note ? `${src.note} · ` : ''}
      Wheel: zoom · Drag: pan · Click: dot · Shift+click: chain a line (release Shift to end) · Right-click a dot/line: name or delete · Saved beside the photo ({sidecarName(entry.name)}).
    </div>
  );
  return { main, side, bottom };
}
