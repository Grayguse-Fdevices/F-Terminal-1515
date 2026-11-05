/** Draws the MGRS (GR) grid or lat/long graticule plus edge rulers on a canvas laid over the map. */
import type * as maplibregl from 'maplibre-gl';
import { forward as toMgrs } from 'mgrs';
import { fmtDms, gridLabel, gridValues, pickDegStep, pickSpacing, utmConverter } from '../../../core/grid';

export type GridMode = 'gr' | 'latlon' | 'off';
/** Ruler sizes: the top ruler holds labels slanted 45° so neighbouring numbers never overlap. */
export const rulerSize = (mode: GridMode) => ({ top: mode === 'gr' ? 40 : 58, left: mode === 'gr' ? 50 : 96 });
const LINE = 'rgba(190, 190, 190, 0.85)', LABEL = '#e6e6e6';

export function drawGrid(map: maplibregl.Map, canvas: HTMLCanvasElement, mode: GridMode) {
  const el = map.getContainer();
  const w = el.clientWidth, h = el.clientHeight, dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (mode === 'off' || w < 50) return;
  const { top: TOP, left: LEFT } = rulerSize(mode);
  const b = map.getBounds();
  const xLabels: Array<[number, string]> = [], yLabels: Array<[number, string]> = [];
  ctx.lineWidth = 1;
  ctx.strokeStyle = LINE;
  let corner = '';

  if (mode === 'gr') {
    const c = map.getCenter();
    const conv = utmConverter(c.lng, c.lat);
    const pts = [[b.getWest(), b.getNorth()], [b.getEast(), b.getNorth()], [b.getWest(), b.getSouth()], [b.getEast(), b.getSouth()], [c.lng, b.getNorth()], [c.lng, b.getSouth()], [b.getWest(), c.lat], [b.getEast(), c.lat]]
      .map(([lo, la]) => conv.toUtm(lo, la));
    const minE = Math.min(...pts.map((p) => p[0])), maxE = Math.max(...pts.map((p) => p[0]));
    const minN = Math.min(...pts.map((p) => p[1])), maxN = Math.max(...pts.map((p) => p[1]));
    const s = pickSpacing(Math.min(maxE - minE, maxN - minN));
    const line = (a: [number, number], z: [number, number], label: string, axis: 'x' | 'y') => {
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const e = a[0] + ((z[0] - a[0]) * i) / 16, n = a[1] + ((z[1] - a[1]) * i) / 16;
        const p = map.project(conv.toLonLat(e, n) as [number, number]);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      // label where the line meets the ruler edge
      const edge = axis === 'x' ? map.project(conv.toLonLat(a[0], maxN) as [number, number]).x : map.project(conv.toLonLat(minE, a[1]) as [number, number]).y;
      (axis === 'x' ? xLabels : yLabels).push([edge, label]);
    };
    for (const e of gridValues(minE, maxE, s)) line([e, minN], [e, maxN], gridLabel(e, s), 'x');
    for (const n of gridValues(minN, maxN, s)) line([minE, n], [maxE, n], gridLabel(n, s), 'y');
    try { const m = toMgrs([c.lng, c.lat], 1); corner = `${m.slice(0, -2).replace(/(\d+[A-Z])([A-Z]{2})$/, '$1 $2')} · ${s >= 1000 ? `${s / 1000} km` : `${s} m`}`; } catch { corner = ''; }
  } else {
    const step = pickDegStep(Math.min(b.getEast() - b.getWest(), b.getNorth() - b.getSouth()));
    for (const lon of gridValues(b.getWest(), b.getEast(), step)) {
      const p1 = map.project([lon, b.getNorth()]), p2 = map.project([lon, b.getSouth()]);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      xLabels.push([p1.x, fmtDms(lon, false, step)]);
    }
    for (const lat of gridValues(b.getSouth(), b.getNorth(), step)) {
      const p1 = map.project([b.getWest(), lat]), p2 = map.project([b.getEast(), lat]);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      yLabels.push([p1.y, fmtDms(lat, true, step)]);
    }
    corner = 'LAT / LONG (WGS84)';
  }

  // Rulers
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillRect(0, 0, w, TOP); ctx.fillRect(0, 0, LEFT, h);
  ctx.fillStyle = LABEL;
  ctx.font = `bold ${mode === 'gr' ? 13 : 11}px "GG Sans", monospace`;
  ctx.textBaseline = 'middle';
  // Top ruler: tick at the line, label slanted 45° up-right from it.
  for (const [x, t] of xLabels) if (x > LEFT + 4 && x < w - 4) {
    ctx.fillRect(x - 0.5, TOP - 6, 1, 6);
    ctx.save(); ctx.translate(x + 2, TOP - 8); ctx.rotate(-Math.PI / 4); ctx.textAlign = 'left'; ctx.fillText(t, 0, 0); ctx.restore();
  }
  // Side ruler: horizontal labels, right-aligned against the tick.
  ctx.textAlign = 'right';
  for (const [y, t] of yLabels) if (y > TOP + 8 && y < h - 8) {
    ctx.fillRect(LEFT - 6, y - 0.5, 6, 1);
    ctx.fillText(t, LEFT - 8, y);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillRect(LEFT, TOP, Math.min(w - LEFT, 8 + corner.length * 8), 20);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.font = 'bold 12px "GG Sans", monospace';
  ctx.fillText(corner, LEFT + 4, TOP + 10);
}
