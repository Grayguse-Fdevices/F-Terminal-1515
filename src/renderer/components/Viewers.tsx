/** File viewers: PDF (pdf.js, offline), image (incl. RAW embedded preview), video, text. */
import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { FsEntry } from '../../core/ggpc';
import { findEmbeddedJpeg } from '../../core/raw';
import { api } from '../api';
import { fileUrl } from '../store';
import { SubHeader } from './ui';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export function PdfViewer({ path }: { path: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1.3);
  const [info, setInfo] = useState('LOADING…');
  useEffect(() => {
    let cancelled = false;
    let doc: pdfjs.PDFDocumentProxy | null = null;
    (async () => {
      try {
        const data = await api.fs.readBinary(path);
        doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
        if (cancelled || !host.current) return;
        host.current.innerHTML = '';
        setInfo(`${doc.numPages} PAGE${doc.numPages === 1 ? '' : 'S'}`);
        for (let n = 1; n <= doc.numPages && !cancelled; n++) {
          const page = await doc.getPage(n);
          const vp = page.getViewport({ scale: zoom });
          const c = document.createElement('canvas');
          c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
          c.className = 'pdf-page';
          host.current?.appendChild(c);
          await page.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp }).promise;
        }
      } catch (e) { if (!cancelled) setInfo(`CANNOT OPEN PDF: ${String((e as Error).message ?? e)}`); }
    })();
    return () => { cancelled = true; void doc?.destroy(); };
  }, [path, zoom]);
  return (
    <div className="viewer">
      <div className="row viewer-bar"><span>{info}</span><span className="grow" />
        <button className="btn ghost" onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button className="btn ghost" onClick={() => setZoom((z) => Math.min(4, z + 0.2))}>+</button>
      </div>
      <div className="pdf-host" ref={host} data-testid="pdf-host" />
    </div>
  );
}

/** Returns an object URL for an image file; RAW files yield their embedded JPEG. */
export async function imageUrlFor(e: FsEntry): Promise<{ url: string; note: string; revoke: boolean }> {
  if (e.kind !== 'raw') return { url: fileUrl(e.path), note: '', revoke: false };
  const bytes = await api.fs.readBinary(e.path);
  const j = findEmbeddedJpeg(bytes);
  if (!j) throw new Error('NO EMBEDDED PREVIEW IN THIS RAW FILE');
  const url = URL.createObjectURL(new Blob([bytes.slice(j.start, j.end)], { type: 'image/jpeg' }));
  return { url, note: `RAW PREVIEW ${j.width}×${j.height} (embedded JPEG)`, revoke: true };
}

export function ImageViewer({ entry }: { entry: FsEntry }) {
  const [src, setSrc] = useState<{ url: string; note: string } | null>(null);
  const [err, setErr] = useState('');
  const [fit, setFit] = useState(true);
  useEffect(() => {
    let r: { url: string; revoke: boolean } | null = null;
    imageUrlFor(entry).then((x) => { r = x; setSrc(x); }).catch((e) => setErr(String((e as Error).message ?? e)));
    return () => { if (r?.revoke) URL.revokeObjectURL(r.url); };
  }, [entry]);
  return (
    <div className="viewer">
      <div className="row viewer-bar"><span>{src?.note}</span><span className="grow" /><button className="btn ghost" onClick={() => setFit(!fit)}>{fit ? '100%' : 'FIT'}</button></div>
      {err ? <div className="msg-err">{err}</div> : src && <div className={`img-host${fit ? ' fit' : ''}`}><img src={src.url} alt={entry.name} data-testid="image-view" /></div>}
    </div>
  );
}

export function VideoPlayer({ entry }: { entry: FsEntry }) {
  const [err, setErr] = useState('');
  return (
    <div className="viewer">
      {err ? <div className="msg-err">{err}</div> : (
        <video className="video" src={fileUrl(entry.path)} controls data-testid="video-view"
          onError={() => setErr(`CANNOT PLAY ${entry.ext.toUpperCase()} – USE MP4 (H.264) OR WEBM`)} />
      )}
    </div>
  );
}

export function TextViewer({ entry }: { entry: FsEntry }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => { void api.fs.readText(entry.path).then(setText).catch((e) => setText(`CANNOT OPEN: ${String(e)}`)); }, [entry]);
  return <div className="viewer"><pre className="text-view" data-testid="text-view">{text ?? 'LOADING…'}</pre></div>;
}

/** Full viewer with a back header; picks the right viewer by file kind. */
export function FileViewer({ entry, back, onBack }: { entry: FsEntry; back: string; onBack: () => void }) {
  return (
    <div className="viewer-wrap">
      <SubHeader back={back} onBack={onBack} title={entry.name} />
      {entry.kind === 'pdf' ? <PdfViewer path={entry.path} />
        : entry.kind === 'image' || entry.kind === 'raw' ? <ImageViewer entry={entry} />
        : entry.kind === 'video' ? <VideoPlayer entry={entry} />
        : entry.kind === 'text' ? <TextViewer entry={entry} />
        : <div className="main-body">NO VIEWER FOR .{entry.ext.toUpperCase() || 'FILE'} FILES</div>}
    </div>
  );
}
