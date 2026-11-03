/** Image annotations: labelled points and lines in image-pixel coordinates (saved beside the photo). */
export interface AnnPoint { id: string; x: number; y: number; label: string }
export interface AnnLine { id: string; a: string; b: string; label: string }
export interface Annotations { version: 1; image: string; points: AnnPoint[]; lines: AnnLine[] }
export const emptyAnn = (image: string): Annotations => ({ version: 1, image, points: [], lines: [] });
export const sidecarName = (imageName: string) => `${imageName}.ggann.json`;

export function sanitiseAnn(v: unknown, image: string): Annotations {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Annotations>;
  const points = Array.isArray(o.points) ? o.points.filter((p) => p && typeof p.id === 'string' && Number.isFinite(p.x) && Number.isFinite(p.y))
    .slice(0, 2000).map((p) => ({ id: p.id.slice(0, 40), x: p.x, y: p.y, label: String(p.label ?? '').slice(0, 60) })) : [];
  const ids = new Set(points.map((p) => p.id));
  const lines = Array.isArray(o.lines) ? o.lines.filter((l) => l && typeof l.id === 'string' && ids.has(l.a) && ids.has(l.b) && l.a !== l.b)
    .slice(0, 2000).map((l) => ({ id: l.id.slice(0, 40), a: l.a, b: l.b, label: String(l.label ?? '').slice(0, 60) })) : [];
  return { version: 1, image, points, lines };
}

/** Next default point label: P1, P2, … (skips labels already used). */
export function nextLabel(a: Annotations): string {
  const used = new Set(a.points.map((p) => p.label));
  for (let n = a.points.length + 1; ; n++) if (!used.has(`P${n}`)) return `P${n}`;
}

/**
 * Adds a point. With `chainFrom` (the previous point of a Shift-click chain) a line is drawn from it.
 * Returns the new state and the new point id (the next chain start).
 */
export function addPoint(a: Annotations, x: number, y: number, id: string, lineId: string, chainFrom: string | null): { ann: Annotations; pointId: string } {
  const p: AnnPoint = { id, x, y, label: nextLabel(a) };
  const lines = chainFrom && a.points.some((q) => q.id === chainFrom) ? [...a.lines, { id: lineId, a: chainFrom, b: id, label: '' }] : a.lines;
  return { ann: { ...a, points: [...a.points, p], lines }, pointId: id };
}
export function removePoint(a: Annotations, id: string): Annotations {
  return { ...a, points: a.points.filter((p) => p.id !== id), lines: a.lines.filter((l) => l.a !== id && l.b !== id) };
}
export const removeLine = (a: Annotations, id: string): Annotations => ({ ...a, lines: a.lines.filter((l) => l.id !== id) });
export function rename(a: Annotations, kind: 'point' | 'line', id: string, label: string): Annotations {
  return kind === 'point' ? { ...a, points: a.points.map((p) => (p.id === id ? { ...p, label: label.slice(0, 60) } : p)) }
    : { ...a, lines: a.lines.map((l) => (l.id === id ? { ...l, label: label.slice(0, 60) } : l)) };
}
/** Zoom about a screen point: keeps the image point under the cursor fixed. */
export function zoomAt(view: { s: number; tx: number; ty: number }, cx: number, cy: number, factor: number, min = 0.05, max = 40) {
  const s = Math.min(max, Math.max(min, view.s * factor));
  const k = s / view.s;
  return { s, tx: cx - (cx - view.tx) * k, ty: cy - (cy - view.ty) * k };
}
/** Connects two existing points (no duplicates, no self-lines). */
export function connect(a: Annotations, from: string, to: string, lineId: string): Annotations {
  if (from === to || !a.points.some((p) => p.id === from) || !a.points.some((p) => p.id === to)) return a;
  if (a.lines.some((l) => (l.a === from && l.b === to) || (l.a === to && l.b === from))) return a;
  return { ...a, lines: [...a.lines, { id: lineId, a: from, b: to, label: '' }] };
}
/** Distance from p to segment ab. */
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
/** Hit test in image pixels with a tolerance (already converted from screen pixels). */
export function hitTest(a: Annotations, x: number, y: number, tol: number): { kind: 'point' | 'line'; id: string } | null {
  let best: { kind: 'point' | 'line'; id: string; d: number } | null = null;
  for (const p of a.points) { const d = Math.hypot(p.x - x, p.y - y); if (d <= tol && (!best || d < best.d)) best = { kind: 'point', id: p.id, d }; }
  if (best) return { kind: best.kind, id: best.id };
  const pt = new Map(a.points.map((p) => [p.id, p]));
  for (const l of a.lines) {
    const A = pt.get(l.a), B = pt.get(l.b); if (!A || !B) continue;
    const d = segDist(x, y, A.x, A.y, B.x, B.y);
    if (d <= tol && (!best || d < best.d)) best = { kind: 'line', id: l.id, d };
  }
  return best && { kind: best.kind, id: best.id };
}
