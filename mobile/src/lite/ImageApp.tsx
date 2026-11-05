/**
 * Lite › Image Analyse: pick photos from the phone (Photos, Files, micro-SD), view, annotate and adjust, export.
 * Touch: tap = dot; CHAIN on = each tap joins the last dot with a line (CHAIN off ends it); long-press a dot or
 * line to name or delete it; pinch / buttons to zoom. Exports go to Documents/GrayGuse.
 */
import { useEffect, useRef, useState } from 'react';
import { files, uid } from '../shared/platform';
import { errText, toast } from '../shared/Shell';
import { addPoint, emptyAnn, hitTest, removeLine, removePoint, rename, type Annotations } from '@core/annotations';

interface Pic { name: string; url: string; w: number; h: number }

export function useImageApp() {
  const [pics, setPics] = useState<Pic[]>([]);
  const [cur, setCur] = useState<Pic | null>(null);
  const [ann, setAnn] = useState<Annotations>(emptyAnn(''));
  const [chain, setChain] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [adj, setAdj] = useState({ bright: 0, contrast: 0, rot: 0 });
  const [menu, setMenu] = useState<{ kind: 'point' | 'line'; id: string; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const press = useRef<{ t: ReturnType<typeof setTimeout>; fired: boolean } | null>(null);

  useEffect(() => () => { for (const p of pics) URL.revokeObjectURL(p.url); }, [pics]);
  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    const out: Pic[] = [];
    for (const f of Array.from(list)) {
      const url = URL.createObjectURL(f);
      const img = new Image(); img.src = url;
      try { await img.decode(); out.push({ name: f.name, url, w: img.naturalWidth, h: img.naturalHeight }); } catch { toast(`CANNOT OPEN ${f.name}`, 'warn'); }
    }
    setPics([...pics, ...out]);
    if (out[0]) open(out[0]);
  };
  const open = (p: Pic) => { setCur(p); setAnn(emptyAnn(p.name)); setLast(null); setZoom(1); setAdj({ bright: 0, contrast: 0, rot: 0 }); };
  const toImg = (cx: number, cy: number) => {
    const r = box.current!.querySelector('img')!.getBoundingClientRect();
    return { x: ((cx - r.left) / r.width) * cur!.w, y: ((cy - r.top) / r.height) * cur!.h, scale: cur!.w / r.width };
  };
  const down = (e: React.PointerEvent) => {
    if (!cur) return;
    const { clientX, clientY } = e;
    press.current = { fired: false, t: setTimeout(() => {
      press.current!.fired = true;
      const p = toImg(clientX, clientY);
      const hit = hitTest(ann, p.x, p.y, 24 * p.scale);
      if (hit) setMenu({ ...hit, text: (hit.kind === 'point' ? ann.points.find((q) => q.id === hit.id)?.label : ann.lines.find((q) => q.id === hit.id)?.label) ?? '' });
    }, 600) };
  };
  const up = (e: React.PointerEvent) => {
    const pr = press.current; press.current = null;
    if (!pr || !cur) return;
    clearTimeout(pr.t);
    if (pr.fired) return;
    const p = toImg(e.clientX, e.clientY);
    if (p.x < 0 || p.y < 0 || p.x > cur.w || p.y > cur.h) return;
    const r = addPoint(ann, p.x, p.y, uid(), uid(), chain ? last : null);
    setAnn(r.ann); setLast(r.pointId);
  };
  const exportImg = async () => {
    if (!cur) return;
    try {
      const img = new Image(); img.src = cur.url; await img.decode();
      const rot = adj.rot % 180 !== 0;
      const c = document.createElement('canvas'); c.width = rot ? cur.h : cur.w; c.height = rot ? cur.w : cur.h;
      const x = c.getContext('2d')!;
      x.translate(c.width / 2, c.height / 2); x.rotate((adj.rot * Math.PI) / 180);
      x.filter = `brightness(${1 + adj.bright / 100}) contrast(${1 + adj.contrast / 100})`;
      x.drawImage(img, -cur.w / 2, -cur.h / 2); x.filter = 'none';
      const k = Math.max(1, Math.max(cur.w, cur.h) / 1200);
      const pt = new Map(ann.points.map((q) => [q.id, q]));
      x.lineWidth = 3 * k; x.strokeStyle = '#ffd400'; x.font = `bold ${15 * k}px monospace`;
      for (const l of ann.lines) { const A = pt.get(l.a)!, B = pt.get(l.b)!; x.beginPath(); x.moveTo(A.x - cur.w / 2, A.y - cur.h / 2); x.lineTo(B.x - cur.w / 2, B.y - cur.h / 2); x.stroke(); if (l.label) { x.fillStyle = '#ffd400'; x.fillText(l.label, (A.x + B.x) / 2 - cur.w / 2, (A.y + B.y) / 2 - cur.h / 2 - 8 * k); } }
      for (const q of ann.points) { x.fillStyle = '#ff2a2a'; x.beginPath(); x.arc(q.x - cur.w / 2, q.y - cur.h / 2, 6 * k, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillText(q.label, q.x - cur.w / 2 + 9 * k, q.y - cur.h / 2 - 9 * k); }
      const b64 = c.toDataURL('image/jpeg', 0.92).split(',')[1];
      const name = `${cur.name.replace(/\.[^.]+$/, '')}-annotated-${Date.now()}.jpg`;
      const where = await files.exportFile(name, b64);
      await files.write(`images/${name}.ggann.json`, JSON.stringify(ann));
      toast(`EXPORTED: ${where}`, 'info', 5000);
    } catch (e) { toast(`EXPORT FAILED: ${errText(e)}`, 'warn'); }
  };

  const k = cur ? 1 : 1;
  const main = !cur ? (
    <div className="pad center" data-testid="li-home">
      <h1>Image Analyse</h1>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void pick(e.target.files)} data-testid="li-input" />
      <button className="btn red" onClick={() => input.current?.click()} data-testid="li-pick">CHOOSE PHOTOS</button>
      <p className="small">Photos, Files or the micro-SD card. RAW files: use the camera's JPEG copy.</p>
      <div className="tiles" style={{ width: '100%' }}>{pics.map((p) => <button key={p.url} className="tile" onClick={() => open(p)}>{p.name}</button>)}</div>
    </div>
  ) : (
    <div className="li-stage" ref={box} onPointerDown={down} onPointerUp={up} onPointerCancel={() => { if (press.current) clearTimeout(press.current.t); press.current = null; }} data-testid="li-stage">
      <div className="li-wrap" style={{ transform: `scale(${zoom}) rotate(${adj.rot}deg)` }}>
        <img src={cur.url} alt={cur.name} draggable={false} style={{ filter: `brightness(${1 + adj.bright / 100}) contrast(${1 + adj.contrast / 100})` }} />
        <svg viewBox={`0 0 ${cur.w} ${cur.h}`} className="li-svg">
          {ann.lines.map((l) => { const A = ann.points.find((q) => q.id === l.a)!, B = ann.points.find((q) => q.id === l.b)!; return <g key={l.id}><line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="#ffd400" strokeWidth={cur.w / 300 * k} />{l.label && <text x={(A.x + B.x) / 2} y={(A.y + B.y) / 2} fill="#ffd400" fontSize={cur.w / 45}>{l.label}</text>}</g>; })}
          {ann.points.map((q) => <g key={q.id} data-testid="li-point"><circle cx={q.x} cy={q.y} r={cur.w / 160} fill="#ff2a2a" stroke="#000" strokeWidth={cur.w / 600} /><text x={q.x + cur.w / 120} y={q.y - cur.w / 120} fill="#fff" stroke="#000" strokeWidth={cur.w / 1500} fontSize={cur.w / 45}>{q.label}</text></g>)}
        </svg>
      </div>
      {menu && (
        <div className="dialog-back" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <div className="dialog"><h2>{menu.kind === 'point' ? 'NAME DOT' : 'NAME LINE'}</h2>
            <input className="field" style={{ borderColor: '#000', color: '#000', background: '#fff' }} value={menu.text} onChange={(e) => setMenu({ ...menu, text: e.target.value })} autoFocus />
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn red" onClick={() => { setAnn(rename(ann, menu.kind, menu.id, menu.text)); setMenu(null); }}>SAVE</button>
              <button className="btn dark" onClick={() => { setAnn(menu.kind === 'point' ? removePoint(ann, menu.id) : removeLine(ann, menu.id)); setMenu(null); }}>DELETE</button>
              <button className="btn" onClick={() => setMenu(null)}>CANCEL</button>
            </div></div>
        </div>
      )}
    </div>
  );
  const side = cur ? (
    <>
      <button className="btn" onClick={() => setCur(null)}>‹ PHOTOS</button>
      <h3>Marks</h3>
      <div className="row"><button className={`btn ${chain ? 'red' : ''}`} onClick={() => { setChain(!chain); if (chain) setLast(null); }} data-testid="li-chain">CHAIN {chain ? 'ON' : 'OFF'}</button></div>
      <p className="small">{ann.points.length} dots · {ann.lines.length} lines. Long-press a mark to name or delete it.</p>
      <h3>View</h3>
      <div className="row"><button className="btn" onClick={() => setZoom(Math.min(6, zoom * 1.5))}>ZOOM +</button><button className="btn" onClick={() => setZoom(Math.max(1, zoom / 1.5))}>ZOOM −</button></div>
      <h3>Adjust</h3>
      <label className="small">Brightness {adj.bright}<input type="range" min={-80} max={80} value={adj.bright} onChange={(e) => setAdj({ ...adj, bright: +e.target.value })} /></label>
      <label className="small">Contrast {adj.contrast}<input type="range" min={-80} max={80} value={adj.contrast} onChange={(e) => setAdj({ ...adj, contrast: +e.target.value })} /></label>
      <button className="btn" onClick={() => setAdj({ ...adj, rot: (adj.rot + 90) % 360 })}>ROTATE 90°</button>
      <h3>Export</h3>
      <button className="btn red" onClick={() => void exportImg()} data-testid="li-export">EXPORT JPEG</button>
    </>
  ) : <p className="small">Exports (with marks and adjustments) are saved to Documents/GrayGuse on this phone.</p>;
  return { main, side };
}
