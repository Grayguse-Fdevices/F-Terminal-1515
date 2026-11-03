/** Image Analyse: Import & edit, Import, Preview image, Preview video. Editing is non-destructive until export. */
import { useEffect, useRef, useState } from 'react';
import { useAnnotator } from './image/Annotator';
import { AppFrame, type AppProps } from '../shell/AppFrame';
import { IconCamera, IconDrive, IconFolder, IconFile } from '../components/icons';
import { BigBoxes, SubHeader } from '../components/ui';
import { FileBrowser } from '../components/FileBrowser';
import { VideoPlayer, imageUrlFor } from '../components/Viewers';
import { api } from '../api';
import { joinPath, pcPath, useUi } from '../store';
import { GG, type FsEntry, type FsRoot } from '../../core/ggpc';
import { safeFileName } from '../../core/notes';

type View = 'home' | 'import' | 'images' | 'videos' | 'edit';
export interface EditQueue { pos: number; total: number; onComplete: (blob: Blob | null, ext: string) => Promise<void>; onSaveAll: (blob: Blob | null, ext: string) => Promise<void> }
interface Ops { rot: 0 | 90 | 180 | 270; flipH: boolean; crop: { x: number; y: number; w: number; h: number } | null; ev: number; brightness: number; contrast: number; saturation: number }
const NO_OPS: Ops = { rot: 0, flipH: false, crop: null, ev: 0, brightness: 0, contrast: 0, saturation: 0 };
type Fmt = 'image/jpeg' | 'image/png' | 'image/webp';
const FMT_EXT: Record<Fmt, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Draws `src` with the given operations into a canvas of the output size (scale ≤ 1 for preview). */
function render(src: ImageBitmap, ops: Ops, canvas: HTMLCanvasElement | OffscreenCanvas, maxDim = Infinity) {
  const rotated = ops.rot === 90 || ops.rot === 270;
  const fullW = rotated ? src.height : src.width, fullH = rotated ? src.width : src.height;
  const c = ops.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const cw = Math.max(1, Math.round(c.w * fullW)), ch = Math.max(1, Math.round(c.h * fullH));
  const scale = Math.min(1, maxDim / Math.max(cw, ch));
  canvas.width = Math.max(1, Math.round(cw * scale)); canvas.height = Math.max(1, Math.round(ch * scale));
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const b = Math.pow(2, ops.ev) * (1 + ops.brightness / 100);
  ctx.filter = `brightness(${b}) contrast(${1 + ops.contrast / 100}) saturate(${1 + ops.saturation / 100})`;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-c.x * fullW, -c.y * fullH);
  ctx.translate(fullW / 2, fullH / 2);
  ctx.rotate((ops.rot * Math.PI) / 180);
  if (ops.flipH) ctx.scale(-1, 1);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  ctx.restore();
}

function Editor({ entry, onDone, queue }: { entry: FsEntry; onDone: () => void; queue?: EditQueue }) {
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [ops, setOps] = useState<Ops>(NO_OPS);
  const [cropMode, setCropMode] = useState(false);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [fmt, setFmt] = useState<Fmt>('image/jpeg');
  const [quality, setQuality] = useState(92);
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let revoke: string | null = null;
    (async () => {
      try {
        const r = await imageUrlFor(entry);
        if (r.revoke) revoke = r.url;
        setNote(r.note);
        const blob = await (await fetch(r.url)).blob();
        setBmp(await createImageBitmap(blob));
      } catch (e) { setErr(String((e as Error).message ?? e)); }
    })();
    return () => { if (revoke) URL.revokeObjectURL(revoke); };
  }, [entry]);

  // Preview: while cropping, show the uncropped image so a new area can be drawn.
  useEffect(() => { if (bmp && cv.current) render(bmp, cropMode ? { ...ops, crop: null } : ops, cv.current, 1600); }, [bmp, ops, cropMode]);

  const rel = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const applyCrop = () => {
    if (!drag) return;
    const x = Math.min(drag.x0, drag.x1), y = Math.min(drag.y0, drag.y1), w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0);
    if (w < 0.02 || h < 0.02) { useUi.getState().toast('CROP AREA TOO SMALL', 'warn'); return; }
    setOps({ ...ops, crop: { x, y, w, h } }); setCropMode(false); setDrag(null);
  };
  const rotate = (d: 90 | -90) => setOps({ ...ops, rot: (((ops.rot + d) % 360) + 360) % 360 as Ops['rot'], crop: null });

  // Reset edits when the queue moves to the next photo.
  useEffect(() => { setOps(NO_OPS); setCropMode(false); setDrag(null); setBmp(null); setErr(''); }, [entry]);
  const [busy, setBusy] = useState(false);
  const renderBlob = async () => {
    if (!bmp) return null;
    const off = new OffscreenCanvas(1, 1);
    render(bmp, ops, off);
    return off.convertToBlob({ type: fmt, quality: quality / 100 });
  };
  const runQueue = async (fn: (b: Blob | null, ext: string) => Promise<void>) => {
    setBusy(true);
    try { await fn(await renderBlob(), FMT_EXT[fmt]); } catch (e) { useUi.getState().toast(`SAVE FAILED: ${String((e as Error).message ?? e)}`, 'error'); }
    finally { setBusy(false); }
  };
  const exportImg = async () => {
    const blob = await renderBlob();
    if (!blob) return;
    const base = safeFileName(entry.name.replace(/\.[^.]+$/, ''));
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const out = joinPath(pcPath(GG.photosEdited), `${base}-edit-${stamp}.${FMT_EXT[fmt]}`);
    await api.fs.writeBinary(out, new Uint8Array(await blob.arrayBuffer()));
    useUi.getState().toast(`EXPORTED: photos › edited › ${out.split(/[\\/]/).pop()}`, 'info', 5000);
  };

  const sel = drag && { left: `${Math.min(drag.x0, drag.x1) * 100}%`, top: `${Math.min(drag.y0, drag.y1) * 100}%`, width: `${Math.abs(drag.x1 - drag.x0) * 100}%`, height: `${Math.abs(drag.y1 - drag.y0) * 100}%` };
  const slider = (k: 'ev' | 'brightness' | 'contrast' | 'saturation', label: string, min: number, max: number, step: number) => (
    <label className="slider"><span>{label} <b>{ops[k] > 0 ? '+' : ''}{ops[k]}</b></span>
      <input type="range" min={min} max={max} step={step} value={ops[k]} onChange={(e) => setOps({ ...ops, [k]: Number(e.target.value) })} data-testid={`adj-${k}`} /></label>
  );

  return {
    main: (
      <div className="viewer-wrap" data-testid="img-editor">
        <SubHeader back="IMAGE ANALYSE" onBack={onDone} title={`${queue ? `QUEUE ${queue.pos}/${queue.total} · ` : ''}EDIT – ${entry.name}`} />
        {err ? <div className="msg-err">{err}</div> : (
          <div className="edit-stage">
            <div className="edit-canvas-wrap">
              <canvas ref={cv} className={cropMode ? 'cropping' : ''} data-testid="edit-canvas"
                onPointerDown={(e) => { if (!cropMode) return; (e.target as HTMLElement).setPointerCapture(e.pointerId); const p = rel(e); setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); }}
                onPointerMove={(e) => { if (cropMode && drag && e.buttons) { const p = rel(e); setDrag({ ...drag, x1: p.x, y1: p.y }); } }} />
              {cropMode && sel && <span className="crop-rect" style={sel} />}
            </div>
          </div>
        )}
      </div>
    ),
    side: (
      <>
        <h3>Transform</h3>
        <div className="row">
          <button className="btn dark" onClick={() => rotate(-90)} data-testid="rot-left">⟲ 90°</button>
          <button className="btn dark" onClick={() => rotate(90)} data-testid="rot-right">⟳ 90°</button>
          <button className="btn dark" onClick={() => setOps({ ...ops, flipH: !ops.flipH, crop: null })}>FLIP</button>
        </div>
        <div className="row" style={{ marginTop: '0.6rem' }}>
          {cropMode
            ? <><button className="btn sel" onClick={applyCrop} data-testid="crop-apply">APPLY CROP</button><button className="btn dark" onClick={() => { setCropMode(false); setDrag(null); }}>CANCEL</button></>
            : <><button className="btn dark" onClick={() => { setCropMode(true); setDrag(null); }} data-testid="crop">CROP</button>{ops.crop && <button className="btn dark" onClick={() => setOps({ ...ops, crop: null })}>UNCROP</button>}</>}
        </div>
        <h3>Adjust</h3>
        {slider('ev', 'Exposure EV', -3, 3, 0.1)}
        {slider('brightness', 'Brightness', -100, 100, 1)}
        {slider('contrast', 'Contrast', -100, 100, 1)}
        {slider('saturation', 'Saturation', -100, 100, 1)}
        <button className="btn dark" onClick={() => setOps(NO_OPS)}>RESET ALL</button>
        <h3>Export</h3>
        <div className="row">
          <select className="field" style={{ width: '10rem' }} value={fmt} onChange={(e) => setFmt(e.target.value as Fmt)} data-testid="exp-fmt">
            <option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WEBP</option>
          </select>
          {fmt !== 'image/png' && <label className="row">Q <input className="field" style={{ width: '6rem' }} type="number" min={40} max={100} value={quality} onChange={(e) => setQuality(Math.min(100, Math.max(40, Number(e.target.value) || 92)))} /></label>}
          {!queue && <button className="btn sel" onClick={() => void exportImg()} disabled={!bmp} data-testid="exp-save">EXPORT</button>}
        </div>
        {queue && (
          <>
            <h3>Edit queue · {queue.pos} of {queue.total}</h3>
            <div className="queue-bar">
              <button className="btn sel" disabled={!bmp || busy} onClick={() => void runQueue(queue.onComplete)} data-testid="q-complete">COMPLETE</button>
              <button className="btn dark" disabled={busy} onClick={() => void runQueue(queue.onSaveAll)} data-testid="q-saveall">SAVE ALL TO LOCAL DRIVE</button>
            </div>
            <p className="small">COMPLETE saves this photo (with edits) to photos › edited and opens the next. SAVE ALL saves this one and the rest of the queue (unedited) to photos › edited.</p>
          </>
        )}
      </>
    ),
    bottom: <div>{bmp ? `SOURCE ${bmp.width}×${bmp.height}` : ''} {note && `· ${note}`} · Exports go to GRAYGUSE PC › photos › edited; the original is never changed.{cropMode && ' · CROP: drag on the image, then APPLY CROP.'}</div>,
  };
}

const isImg = (e: FsEntry) => e.kind === 'image' || e.kind === 'raw';
const isMedia = (e: FsEntry) => isImg(e) || e.kind === 'video';
const stampNow = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);

/** Removable media, refreshed automatically while the import page is open. */
function useRemovable(active: boolean) {
  const [media, setMedia] = useState<FsRoot[] | null>(null);
  useEffect(() => {
    if (!active) return;
    let stop = false;
    const poll = () => api.fs.removable().then((m) => { if (!stop) setMedia(m); }).catch(() => { if (!stop) setMedia([]); });
    void poll();
    const t = setInterval(poll, 3000);
    return () => { stop = true; clearInterval(t); };
  }, [active]);
  return media;
}

export function ImageAnalyse({ slots }: AppProps) {
  const [view, setView] = useState<View>('home');
  const [entry, setEntry] = useState<FsEntry | null>(null);
  const [preview, setPreview] = useState<FsEntry | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [drive, setDrive] = useState<string | null>(null);
  const [queue, setQueue] = useState<FsEntry[]>([]);
  const [qPos, setQPos] = useState(0);
  const media = useRemovable(view === 'import');
  const toast = useUi.getState().toast;

  // Keep a valid drive selected as media come and go.
  useEffect(() => {
    if (!media) return;
    if (!media.length) setDrive(null);
    else if (!drive || !media.some((m) => m.path === drive)) setDrive(media[0].path);
  }, [media, drive]);

  const destFor = (e: FsEntry) => (e.kind === 'video' ? GG.videos : GG.photos);
  const importFiles = async (files: FsEntry[]) => {
    let ok = 0;
    for (const f of files) {
      try { await api.fs.copyInto(f.path, pcPath(destFor(f))); ok++; }
      catch (e) { toast(`IMPORT FAILED: ${f.name}`, 'error'); api.log('warn', `import ${f.name}: ${String(e)}`); }
    }
    if (ok) toast(`IMPORTED ${ok} FILE${ok === 1 ? '' : 'S'} TO LOCAL DRIVE`, 'info');
    setRefresh((n) => n + 1);
    return ok;
  };
  const editFirst = async (files: FsEntry[]) => {
    const imgs = files.filter(isImg), others = files.filter((f) => !isImg(f));
    if (others.length) await importFiles(others);
    if (!imgs.length) return;
    setQueue(imgs); setQPos(0); setView('edit');
  };
  const finishQueue = (saved: number) => {
    toast(`EDIT QUEUE DONE – ${saved} SAVED TO photos › edited`, 'info', 5000);
    setQueue([]); setQPos(0); setView('home'); setRefresh((n) => n + 1);
  };
  const saveBlob = async (f: FsEntry, blob: Blob, ext: string) => {
    const out = joinPath(pcPath(GG.photosEdited), `${safeFileName(f.name.replace(/\.[^.]+$/, ''))}-edit-${stampNow()}.${ext}`);
    await api.fs.writeBinary(out, new Uint8Array(await blob.arrayBuffer()));
  };
  const queueCtl: EditQueue | undefined = view === 'edit' && queue.length ? {
    pos: qPos + 1, total: queue.length,
    onComplete: async (blob, ext) => {
      if (blob) await saveBlob(queue[qPos], blob, ext);
      if (qPos + 1 >= queue.length) finishQueue(queue.length);
      else { toast(`SAVED ${qPos + 1}/${queue.length}`, 'info', 1500); setQPos(qPos + 1); }
    },
    onSaveAll: async (blob, ext) => {
      if (blob) await saveBlob(queue[qPos], blob, ext);
      else await api.fs.copyInto(queue[qPos].path, pcPath(GG.photosEdited));
      for (const f of queue.slice(qPos + 1)) await api.fs.copyInto(f.path, pcPath(GG.photosEdited));
      finishQueue(queue.length);
    },
  } : undefined;
  const home = () => setView('home');

  if (view === 'edit' && queueCtl) {
    return <EditorFrame slots={slots} entry={queue[qPos]} queue={queueCtl}
      onDone={() => { toast(`EDIT QUEUE CLOSED – ${queue.length - qPos} NOT SAVED`, 'warn'); setQueue([]); setView('import'); }} />;
  }
  if (view === 'edit' && entry) {
    return <EditorFrame slots={slots} entry={entry} onDone={() => { setEntry(null); setView('images'); setRefresh((n) => n + 1); }} />;
  }
  if (view === 'images' && preview) {
    return <AnnotatorFrame slots={slots} entry={preview} onBack={() => setPreview(null)} onEdit={() => { setEntry(preview); setView('edit'); }} />;
  }

  let main: React.ReactNode;
  let side: React.ReactNode = <><h3>Sources</h3><p className="small">Removable media (SD cards, USB sticks and drives) appear automatically under Import image. Imported photos go to photos, videos to videos.</p>
    <h3>Formats</h3><p className="small">JPEG PNG WEBP GIF BMP AVIF · RAW (CR2 CR3 NEF ARW DNG ORF RAF RW2 PEF…) via embedded preview · Video MP4/H.264, WEBM.</p></>;
  if (view === 'home') {
    main = (
      <div className="main-body" data-testid="img-home">
        <h1><IconCamera />Image Analyse</h1>
        <BigBoxes cols={3} items={[
          { id: 'import', label: 'Import image', icon: <IconDrive />, onClick: () => setView('import') },
          { id: 'images', label: 'Preview image', icon: <IconFolder />, onClick: () => { setPreview(null); setView('images'); } },
          { id: 'videos', label: 'Preview video', icon: <IconFile label="MP4" />, onClick: () => { setPreview(null); setView('videos'); } },
        ]} />
      </div>
    );
  } else if (view === 'import') {
    main = (
      <div className="main-body fill" data-testid="img-import">
        <SubHeader back="IMAGE ANALYSE" onBack={home} title="Import image – removable media" />
        {media === null ? <p className="small">SEARCHING FOR REMOVABLE MEDIA…</p> : !media.length ? (
          <div className="media-none" data-testid="no-media">NO REMOVABLE MEDIA FOUND<div className="small" style={{ fontWeight: 400, marginTop: '0.5rem' }}>Insert an SD card or USB drive – it appears here automatically.</div></div>
        ) : (
          <>
            <div className="media-row">
              {media.map((m) => (
                <button key={m.id} className={`btn ${m.path === drive ? 'sel' : 'dark'}`} onClick={() => setDrive(m.path)} data-testid={`media-${m.label}`}>
                  <IconDrive className="ib" />{m.label}
                </button>
              ))}
            </div>
            {drive && <FileBrowser key={drive} lockTo={drive} refreshKey={refresh} filter={isMedia} onOpen={() => {}} testid="fb-import"
              pick={{ label: 'IMPORT TO LOCAL DRIVE', testid: 'imp-local', onPick: (f) => void importFiles(f), more: [{ label: 'EDIT FIRST', testid: 'imp-edit', onPick: (f) => void editFirst(f) }] }} />}
          </>
        )}
      </div>
    );
    side = <><h3>Import</h3><p className="small">Select photos/videos, then IMPORT TO LOCAL DRIVE (photos/videos folders) or EDIT FIRST: the selected photos open one after another; COMPLETE saves each to photos › edited.</p>{side}</>;
  } else if (preview) {
    main = (
      <div className="viewer-wrap">
        <SubHeader back="VIDEOS" onBack={() => setPreview(null)} title={preview.name} />
        <VideoPlayer entry={preview} />
      </div>
    );
  } else {
    main = (
      <div className="main-body fill">
        <SubHeader back="IMAGE ANALYSE" onBack={home} title={view === 'images' ? 'Photos' : 'Videos'} />
        <FileBrowser key={view} refreshKey={refresh} lockTo={pcPath(view === 'images' ? GG.photos : GG.videos)} filter={view === 'images' ? isImg : (e) => e.kind === 'video'} onOpen={setPreview} testid="fb-media" />
      </div>
    );
  }

  return (
    <AppFrame slots={slots} title="Image Analyse" icon={<IconCamera />} main={main} side={side}
      bottom={<div>{view === 'import' ? 'Removable media are checked every few seconds. Originals on the card are never changed.' : 'Select a task above. Originals are never modified.'}</div>}
    />
  );
}

function EditorFrame({ slots, entry, onDone, queue }: { slots: AppProps['slots']; entry: FsEntry; onDone: () => void; queue?: EditQueue }) {
  const parts = Editor({ entry, onDone, queue });
  return <AppFrame slots={slots} title="Image Analyse" icon={<IconCamera />} main={parts.main} side={parts.side} bottom={parts.bottom} />;
}

function AnnotatorFrame({ slots, entry, onBack, onEdit }: { slots: AppProps['slots']; entry: FsEntry; onBack: () => void; onEdit: () => void }) {
  const a = useAnnotator(entry);
  const main = (
    <div className="viewer-wrap">
      <SubHeader back="IMAGES" onBack={onBack} title={entry.name} right={<button className="btn sel" onClick={onEdit} data-testid="img-edit">EDIT</button>} />
      {a.main}
    </div>
  );
  return <AppFrame slots={slots} title="Image Analyse" icon={<IconCamera />} main={main} side={a.side} bottom={a.bottom} />;
}
